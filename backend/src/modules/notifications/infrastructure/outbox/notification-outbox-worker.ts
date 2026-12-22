import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { AssetQuote } from '../../../asset-quote.entity';
import { Operation } from '../../../operation.entity';
import { OperationType } from '../../../operation-type.entity';
import { AppUser } from '../../../user.entity';
import {
  EXCHANGE_RATE_PROVIDER,
  type ExchangeRateProvider,
} from '../../../prices/application/ports/exchange-rate.provider';
import { PortfolioGainThresholdCrossedEvent } from '../../domain/events/portfolio-gain-threshold-crossed.event';
import {
  calculatePortfolioReturn,
  crossedPortfolioThreshold,
} from '../../domain/portfolio-performance';
import { SendPortfolioGainEmail } from '../../application/services/send-portfolio-gain-email';
import { EMAIL_SENDER, type EmailSender } from '../../application/ports/email-sender';
import { Notification } from '../../notification.entity';
import { PortfolioAlertPreference } from '../../portfolio-alert-preference.entity';
import { InboxMessage } from '../../../shared/infrastructure/inbox-message.entity';
import { OutboxMessage } from '../../../shared/infrastructure/outbox-message.entity';

type ClaimedMessage = {
  event_id: string;
  event_name: string;
  event_version: number;
  aggregate_id: string;
  owner_id: string | null;
  occurred_at: Date;
  payload: Record<string, unknown>;
  attempts: number;
};

const MAX_ATTEMPTS = Number(process.env.OUTBOX_MAX_ATTEMPTS ?? 10);
const OUTBOX_BATCH_SIZE = Number(process.env.OUTBOX_BATCH_SIZE ?? 20);
const OUTBOX_POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS ?? 5_000);

@Injectable()
export class NotificationOutboxWorker {
  private readonly logger = new Logger(NotificationOutboxWorker.name);
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(PortfolioAlertPreference)
    private readonly preferences: Repository<PortfolioAlertPreference>,
    private readonly sendPortfolioGainEmail: SendPortfolioGainEmail,
    @Inject(EXCHANGE_RATE_PROVIDER) private readonly exchangeRates: ExchangeRateProvider,
    @Inject(EMAIL_SENDER) private readonly emailSender: EmailSender,
  ) {}

  @Interval(OUTBOX_POLL_INTERVAL_MS)
  async dispatchPending() {
    if (this.running) return;
    this.running = true;
    try {
      // Sequential draining preserves event ordering and keeps database pressure bounded.
      // eslint-disable-next-line no-await-in-loop
      for (let count = 0; count < OUTBOX_BATCH_SIZE; count += 1) {
        // eslint-disable-next-line no-await-in-loop
        const message = await this.claimNext();
        if (!message) return;
        try {
          if (message.event_name === 'AssetQuotesRefreshed') {
            // eslint-disable-next-line no-await-in-loop
            await this.evaluateAlerts(message);
          } else if (message.event_name === 'PortfolioGainThresholdCrossed') {
            // eslint-disable-next-line no-await-in-loop
            await this.persistThresholdNotification(message);
          } else if (message.event_name === 'PortfolioGainThresholdEmailRequested') {
            // eslint-disable-next-line no-await-in-loop
            await this.deliverThresholdEmail(message);
          } else if (message.event_name === 'EmailDeliveryRequested') {
            // eslint-disable-next-line no-await-in-loop
            await this.deliverQueuedEmail(message);
          } else {
            // eslint-disable-next-line no-await-in-loop
            await this.failPermanently(message, 'Unsupported event name');
          }
        } catch (error) {
          // eslint-disable-next-line no-await-in-loop
          await this.retry(message, error);
        }
      }
    } finally {
      this.running = false;
    }
  }

  @Interval(60_000)
  async reportOutboxHealth() {
    const [health] = await this.dataSource.query(
      `SELECT count(*) FILTER (
                WHERE processed_at IS NULL AND failed_at IS NULL
              )::int AS pending,
              count(*) FILTER (WHERE failed_at IS NOT NULL)::int AS failed,
              extract(epoch FROM (now() - min(occurred_at) FILTER (
                WHERE processed_at IS NULL AND failed_at IS NULL
              )))::int AS oldest_pending_seconds
       FROM event_outbox`,
    );
    const pending = Number(health?.pending ?? 0);
    const failed = Number(health?.failed ?? 0);
    const oldestPendingSeconds = Number(health?.oldest_pending_seconds ?? 0);
    if (failed > 0 || oldestPendingSeconds > 300) {
      this.logger.warn(
        `Outbox health: pending=${pending}, failed=${failed}, oldestPendingSeconds=${oldestPendingSeconds}.`,
      );
    } else {
      this.logger.log(
        `Outbox health: pending=${pending}, failed=${failed}, oldestPendingSeconds=${oldestPendingSeconds}.`,
      );
    }
  }

  private claimNext() {
    return this.dataSource.transaction(async (manager) => {
      const rows = (await manager.query(
        `SELECT event_id, event_name, event_version, aggregate_id, owner_id,
                occurred_at, payload, attempts
         FROM event_outbox
         WHERE processed_at IS NULL
           AND failed_at IS NULL
           AND available_at <= now()
           AND (locked_until IS NULL OR locked_until <= now())
         ORDER BY occurred_at, event_id
         FOR UPDATE SKIP LOCKED
         LIMIT 1`,
      )) as ClaimedMessage[];
      const message = rows[0];
      if (!message) return null;
      await manager.query(
        `UPDATE event_outbox
         SET locked_until = now() + interval '2 minutes', attempts = attempts + 1
         WHERE event_id = $1`,
        [message.event_id],
      );
      return { ...message, attempts: Number(message.attempts) + 1 };
    });
  }

  private async evaluateAlerts(message: ClaimedMessage) {
    await this.dataSource.transaction(async (manager) => {
      const insertedInbox = await this.insertInbox(manager, 'portfolio-alert-evaluator', message);
      if (!insertedInbox) {
        await this.markProcessed(manager, message.event_id);
        return;
      }

      const usersRepository = manager.getRepository(AppUser);
      const operationsRepository = manager.getRepository(Operation);
      const typesRepository = manager.getRepository(OperationType);
      const quotesRepository = manager.getRepository(AssetQuote);
      const preferencesRepository = manager.getRepository(PortfolioAlertPreference);
      const users = await usersRepository.find({ where: { active: true } });
      if (!users.length) {
        await this.markProcessed(manager, message.event_id);
        return;
      }
      const ownerIds = users.map(({ id }) => id);
      const [operations, types, quotes] = await Promise.all([
        operationsRepository.find({ where: { ownerId: In(ownerIds) } }),
        typesRepository.find(),
        quotesRepository.find(),
      ]);
      await preferencesRepository
        .createQueryBuilder()
        .insert()
        .values(ownerIds.map((ownerId) => ({ ownerId })))
        .orIgnore()
        .execute();
      const effectByType = new Map(types.map((type) => [type.code, type.effect]));
      const priceBySymbol = new Map(
        quotes.flatMap((quote) =>
          quote.priceEur == null ? [] : [[quote.symbol, Number(quote.priceEur)] as const],
        ),
      );
      // Serialize threshold transitions per owner across concurrent workers.
      const prefs = await preferencesRepository
        .createQueryBuilder('preference')
        .setLock('pessimistic_write')
        .where('preference.owner_id IN (:...ownerIds)', { ownerIds })
        .andWhere('preference.enabled = true')
        .orderBy('preference.owner_id', 'ASC')
        .getMany();
      const operationsByUser = new Map<string, Operation[]>();
      for (const operation of operations) {
        if (!operation.ownerId) continue;
        const current = operationsByUser.get(operation.ownerId) ?? [];
        current.push(operation);
        operationsByUser.set(operation.ownerId, current);
      }

      for (const preference of prefs) {
        const portfolioReturn = calculatePortfolioReturn(
          operationsByUser.get(preference.ownerId) ?? [],
          effectByType,
          priceBySymbol,
        );
        if (!portfolioReturn) continue;
        const thresholdPercent = Number(preference.thresholdPercent);
        if (
          crossedPortfolioThreshold(
            portfolioReturn.gainPercent,
            thresholdPercent,
            preference.aboveThreshold,
          )
        ) {
          const event = new PortfolioGainThresholdCrossedEvent(
            preference.ownerId,
            thresholdPercent,
            portfolioReturn.gainPercent,
            portfolioReturn.gainEur,
            new Date(),
          );
          // eslint-disable-next-line no-await-in-loop
          await this.enqueue(manager, {
            eventId: event.eventId,
            eventName: event.eventName,
            eventVersion: event.eventVersion,
            aggregateId: event.ownerId,
            ownerId: event.ownerId,
            occurredAt: event.occurredAt,
            payload: {
              thresholdPercent: event.thresholdPercent,
              gainPercent: event.gainPercent,
              gainEur: event.gainEur,
            },
          });
        }
        preference.aboveThreshold = portfolioReturn.gainPercent >= thresholdPercent;
        // eslint-disable-next-line no-await-in-loop
        await preferencesRepository.save(preference);
      }
      await this.markProcessed(manager, message.event_id);
    });
  }

  private async persistThresholdNotification(message: ClaimedMessage) {
    await this.dataSource.transaction(async (manager) => {
      const insertedInbox = await this.insertInbox(
        manager,
        'portfolio-alert-notification',
        message,
      );
      if (!insertedInbox) {
        await this.markProcessed(manager, message.event_id);
        return;
      }
      const payload = message.payload;
      const ownerId = message.owner_id;
      if (!ownerId) throw new Error('Threshold event has no owner');
      const notifications = manager.getRepository(Notification);
      await notifications
        .createQueryBuilder()
        .insert()
        .values({
          ownerId,
          eventKey: `portfolio-gain-${message.event_id}`,
          type: 'PORTFOLIO_GAIN_THRESHOLD',
          title: 'portfolio.gainThreshold',
          data: {
            thresholdPercent: Number(payload.thresholdPercent),
            gainPercent: Number(payload.gainPercent),
            gainEur: Number(payload.gainEur),
          },
          readAt: null,
        })
        .orIgnore()
        .execute();

      const preference = await manager.getRepository(PortfolioAlertPreference).findOne({
        where: { ownerId, enabled: true, emailEnabled: true },
      });
      const user = await manager.getRepository(AppUser).findOne({
        where: { id: ownerId, active: true },
        select: { id: true },
      });
      if (preference && user) {
        await this.enqueue(manager, {
          eventId: randomUUID(),
          eventName: 'PortfolioGainThresholdEmailRequested',
          eventVersion: 1,
          aggregateId: ownerId,
          ownerId,
          occurredAt: new Date(),
          payload: {
            sourceEventId: message.event_id,
            thresholdPercent: Number(payload.thresholdPercent),
            gainPercent: Number(payload.gainPercent),
            gainEur: Number(payload.gainEur),
          },
        });
      }
      await this.markProcessed(manager, message.event_id);
    });
  }

  private async deliverThresholdEmail(message: ClaimedMessage) {
    const ownerId = message.owner_id;
    if (!ownerId) throw new Error('Email request has no owner');
    const [preference, user] = await Promise.all([
      this.preferences.findOne({ where: { ownerId, enabled: true, emailEnabled: true } }),
      this.users.findOne({
        where: { id: ownerId, active: true },
        select: { id: true, email: true, currency: true },
      }),
    ]);
    if (!preference || !user) {
      await this.markProcessedOutsideTransaction(message.event_id);
      return;
    }
    let currency: 'EUR' | 'USD' = user.currency === 'USD' ? 'USD' : 'EUR';
    let eurUsdRate: number | undefined;
    if (currency === 'USD') {
      try {
        eurUsdRate = (await this.exchangeRates.getEurUsdRate()).rate;
      } catch {
        currency = 'EUR';
      }
    }
    const payload = message.payload;
    await this.sendPortfolioGainEmail.execute({
      to: user.email,
      thresholdPercent: Number(payload.thresholdPercent),
      gainPercent: Number(payload.gainPercent),
      gainEur: Number(payload.gainEur),
      currency,
      ...(eurUsdRate ? { eurUsdRate } : {}),
    });
    await this.markProcessedOutsideTransaction(message.event_id);
  }

  private async deliverQueuedEmail(message: ClaimedMessage) {
    const duplicate = await this.dataSource.getRepository(InboxMessage).findOne({
      where: { consumerName: 'email-delivery', eventId: message.event_id },
      select: { eventId: true },
    });
    if (duplicate) {
      await this.markProcessedOutsideTransaction(message.event_id);
      return;
    }

    const payload = message.payload;
    if (
      typeof payload.to !== 'string' ||
      typeof payload.subject !== 'string' ||
      typeof payload.text !== 'string' ||
      typeof payload.html !== 'string'
    ) {
      throw new Error('Invalid email delivery payload');
    }
    const attachments = payload.attachments;
    if (attachments !== undefined && !Array.isArray(attachments)) {
      throw new Error('Invalid email attachment payload');
    }
    const parsedAttachments = (attachments ?? []).map((attachment) => {
      if (
        typeof attachment !== 'object' ||
        attachment === null ||
        !('filename' in attachment) ||
        typeof attachment.filename !== 'string' ||
        !('contentType' in attachment) ||
        typeof attachment.contentType !== 'string' ||
        !('contentBase64' in attachment) ||
        typeof attachment.contentBase64 !== 'string'
      ) {
        throw new Error('Invalid email attachment payload');
      }
      return {
        filename: attachment.filename,
        contentType: attachment.contentType,
        content: Buffer.from(attachment.contentBase64, 'base64'),
      };
    });

    await this.emailSender.send({
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      messageId: `<${message.event_id}@cryptolio>`,
      ...(parsedAttachments.length ? { attachments: parsedAttachments } : {}),
    });
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(InboxMessage).insert({
        consumerName: 'email-delivery',
        eventId: message.event_id,
      });
      await this.markProcessed(manager, message.event_id);
    });
  }

  private insertInbox(manager: EntityManager, consumerName: string, message: ClaimedMessage) {
    return manager
      .getRepository(InboxMessage)
      .createQueryBuilder()
      .insert()
      .values({ consumerName, eventId: message.event_id })
      .orIgnore()
      .execute()
      .then((result) => (result.identifiers?.length ?? 0) > 0);
  }

  private enqueue(
    manager: EntityManager,
    event: {
      eventId: string;
      eventName: string;
      eventVersion: number;
      aggregateId: string;
      ownerId: string | null;
      occurredAt: Date;
      payload: Record<string, unknown>;
    },
  ) {
    return manager.getRepository(OutboxMessage).insert({
      eventId: event.eventId,
      eventName: event.eventName,
      eventVersion: event.eventVersion,
      aggregateId: event.aggregateId,
      ownerId: event.ownerId,
      occurredAt: event.occurredAt,
      payload: () => JSON.stringify(event.payload),
    });
  }

  private markProcessed(manager: EntityManager, eventId: string) {
    return manager.query(
      'UPDATE event_outbox SET processed_at = now(), locked_until = NULL WHERE event_id = $1',
      [eventId],
    );
  }

  private markProcessedOutsideTransaction(eventId: string) {
    return this.dataSource.query(
      'UPDATE event_outbox SET processed_at = now(), locked_until = NULL WHERE event_id = $1',
      [eventId],
    );
  }

  private async retry(message: ClaimedMessage, error: unknown) {
    const delaySeconds = Math.min(3600, 5 * 2 ** Math.min(message.attempts - 1, 9));
    const errorText =
      error instanceof Error ? error.message.slice(0, 500) : 'Unknown processing error';
    await this.dataSource.query(
      `UPDATE event_outbox
       SET locked_until = NULL,
           available_at = now() + ($2 * interval '1 second'),
           failed_at = CASE WHEN attempts >= $3 THEN now() ELSE NULL END,
           last_error = $4
       WHERE event_id = $1`,
      [message.event_id, delaySeconds, MAX_ATTEMPTS, errorText],
    );
    if (message.attempts >= MAX_ATTEMPTS) {
      this.logger.error(
        `Event ${message.event_id} moved to failed state after ${MAX_ATTEMPTS} attempts.`,
      );
    }
  }

  private failPermanently(message: ClaimedMessage, reason: string) {
    this.logger.error(`Event ${message.event_id} cannot be processed: ${reason}.`);
    return this.dataSource.query(
      'UPDATE event_outbox SET failed_at = now(), locked_until = NULL, last_error = $2 WHERE event_id = $1',
      [message.event_id, reason],
    );
  }
}
