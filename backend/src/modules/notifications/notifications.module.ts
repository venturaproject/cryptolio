import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Patch,
  Param,
  Req,
  UseGuards,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { CqrsModule, EventBus, EventsHandler, IEventHandler } from '@nestjs/cqrs';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { IsBoolean, IsNumber, Max, Min } from 'class-validator';
import { Request } from 'express';
import { In, IsNull, Repository } from 'typeorm';
import { AuthModule, readSession, SessionGuard } from '../auth.module';
import { Operation } from '../operation.entity';
import { OperationType } from '../operation-type.entity';
import { AssetQuote } from '../asset-quote.entity';
import { AppUser } from '../user.entity';
import { CurrencyPresentationService } from '../currency/currency-presentation.service';
import { CurrencyModule } from '../currency/currency.module';
import { PricesModule } from '../prices.module';
import {
  EXCHANGE_RATE_PROVIDER,
  type ExchangeRateProvider,
} from '../prices/application/ports/exchange-rate.provider';
import { AssetQuotesRefreshedEvent } from './application/events/asset-quotes-refreshed.event';
import { Notification } from './notification.entity';
import { PortfolioAlertPreference } from './portfolio-alert-preference.entity';
import { PortfolioGainThresholdCrossedEvent } from './domain/events/portfolio-gain-threshold-crossed.event';
import { SendPortfolioGainEmail } from './application/services/send-portfolio-gain-email';
import { EMAIL_SENDER } from './application/ports/email-sender';
import { SmtpEmailSender } from './infrastructure/smtp-email-sender';
import {
  calculatePortfolioReturn,
  crossedPortfolioThreshold,
} from './domain/portfolio-performance';

class UpdatePortfolioAlertDto {
  @IsBoolean()
  enabled!: boolean;

  @IsNumber()
  @Min(0.1)
  @Max(1000)
  thresholdPercent!: number;

  @IsBoolean()
  emailEnabled!: boolean;
}

@Controller('notifications')
@UseGuards(SessionGuard)
class NotificationsController {
  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectRepository(PortfolioAlertPreference)
    private readonly preferences: Repository<PortfolioAlertPreference>,
    private readonly currencyPresentation: CurrencyPresentationService,
  ) {}

  private owner(request: Request) {
    const session = readSession(request);
    if (!session) throw new BadRequestException();
    return session.id;
  }

  @Get()
  async list(@Req() request: Request) {
    const ownerId = this.owner(request);
    const items = await this.notifications.find({
      where: { ownerId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    const currency = await this.currencyPresentation.context(ownerId);
    return {
      notifications: items.map((item) => ({
        ...item,
        data: {
          ...item.data,
          ...(typeof item.data.gainEur === 'number'
            ? {
                displayGain: this.currencyPresentation.amount(item.data.gainEur, currency),
                displayCurrency: currency.currency,
              }
            : {}),
        },
      })),
      currency: currency.currency,
      sourceCurrency: 'EUR',
      exchangeRate: currency.rate,
      exchangeRateDate: currency.rateDate,
      unreadCount: items.filter((item) => !item.readAt).length,
    };
  }

  @Get('portfolio-alert')
  async getPortfolioAlert(@Req() request: Request) {
    const ownerId = this.owner(request);
    const preference =
      (await this.preferences.findOne({ where: { ownerId } })) ??
      (await this.preferences.save(this.preferences.create({ ownerId })));
    return {
      enabled: preference?.enabled ?? true,
      emailEnabled: preference?.emailEnabled ?? false,
      emailConfigured: Boolean(
        process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_FROM?.trim() &&
        process.env.SMTP_USERNAME?.trim() &&
        process.env.SMTP_PASSWORD,
      ),
      thresholdPercent: Number(preference?.thresholdPercent ?? 5),
    };
  }

  @Patch('portfolio-alert')
  async savePortfolioAlert(@Req() request: Request, @Body() body: UpdatePortfolioAlertDto) {
    if (
      typeof body.enabled !== 'boolean' ||
      typeof body.emailEnabled !== 'boolean' ||
      typeof body.thresholdPercent !== 'number' ||
      !Number.isFinite(body.thresholdPercent) ||
      body.thresholdPercent < 0.1 ||
      body.thresholdPercent > 1000
    ) {
      throw new BadRequestException('PORTFOLIO_ALERT_SETTINGS_INVALID');
    }
    const ownerId = this.owner(request);
    const preference = await this.preferences.findOne({ where: { ownerId } });
    const sameConfiguration =
      preference?.enabled === body.enabled &&
      preference?.emailEnabled === body.emailEnabled &&
      Number(preference?.thresholdPercent) === body.thresholdPercent;
    const saved = await this.preferences.save(
      this.preferences.create({
        ...preference,
        ownerId,
        enabled: body.enabled,
        emailEnabled: body.emailEnabled,
        thresholdPercent: body.thresholdPercent.toFixed(3),
        aboveThreshold: sameConfiguration ? preference.aboveThreshold : false,
      }),
    );
    return {
      enabled: saved.enabled,
      emailEnabled: saved.emailEnabled,
      emailConfigured: Boolean(
        process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_FROM?.trim() &&
        process.env.SMTP_USERNAME?.trim() &&
        process.env.SMTP_PASSWORD,
      ),
      thresholdPercent: Number(saved.thresholdPercent),
    };
  }

  @Patch('read-all')
  async markAllRead(@Req() request: Request) {
    const ownerId = this.owner(request);
    await this.notifications.update({ ownerId, readAt: IsNull() }, { readAt: new Date() });
    return { success: true };
  }

  @Patch(':id/read')
  async markRead(@Req() request: Request, @Param('id') id: string) {
    const ownerId = this.owner(request);
    await this.notifications.update({ id, ownerId }, { readAt: new Date() });
    return { success: true };
  }

  @Delete()
  async deleteAll(@Req() request: Request) {
    await this.notifications.delete({ ownerId: this.owner(request) });
    return { success: true };
  }

  @Delete(':id')
  async deleteOne(@Req() request: Request, @Param('id') id: string) {
    await this.notifications.delete({ id, ownerId: this.owner(request) });
    return { success: true };
  }
}

@EventsHandler(AssetQuotesRefreshedEvent)
class EvaluatePortfolioAlertsHandler implements IEventHandler<AssetQuotesRefreshedEvent> {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(Operation) private readonly operations: Repository<Operation>,
    @InjectRepository(OperationType) private readonly types: Repository<OperationType>,
    @InjectRepository(AssetQuote) private readonly quotes: Repository<AssetQuote>,
    @InjectRepository(PortfolioAlertPreference)
    private readonly preferences: Repository<PortfolioAlertPreference>,
    private readonly eventBus: EventBus,
  ) {}

  async handle(event: AssetQuotesRefreshedEvent) {
    void event;
    const users = await this.users.find({ where: { active: true } });
    if (!users.length) return;
    const [operations, types, quotes] = await Promise.all([
      this.operations.find({ where: { ownerId: In(users.map((user) => user.id)) } }),
      this.types.find(),
      this.quotes.find(),
    ]);
    await this.preferences
      .createQueryBuilder()
      .insert()
      .values(users.map(({ id }) => ({ ownerId: id })))
      .orIgnore()
      .execute();
    const effectByType = new Map(types.map((type) => [type.code, type.effect]));
    const priceBySymbol = new Map(
      quotes.flatMap((quote) =>
        quote.priceEur == null ? [] : [[quote.symbol, Number(quote.priceEur)] as const],
      ),
    );
    const prefs = await this.preferences.find({
      where: { ownerId: In(users.map((user) => user.id)), enabled: true },
    });
    const operationsByUser = new Map<string, Operation[]>();
    for (const operation of operations) {
      if (!operation.ownerId) continue;
      const current = operationsByUser.get(operation.ownerId) ?? [];
      current.push(operation);
      operationsByUser.set(operation.ownerId, current);
    }
    const pendingWrites: Promise<unknown>[] = [];
    for (const preference of prefs) {
      const portfolioReturn = calculatePortfolioReturn(
        operationsByUser.get(preference.ownerId) ?? [],
        effectByType,
        priceBySymbol,
      );
      if (!portfolioReturn) continue;
      const thresholdPercent = Number(preference.thresholdPercent);
      const crossed = portfolioReturn.gainPercent >= thresholdPercent;
      if (
        crossedPortfolioThreshold(
          portfolioReturn.gainPercent,
          thresholdPercent,
          preference.aboveThreshold,
        )
      ) {
        this.eventBus.publish(
          new PortfolioGainThresholdCrossedEvent(
            preference.ownerId,
            thresholdPercent,
            portfolioReturn.gainPercent,
            portfolioReturn.gainEur,
            new Date(),
          ),
        );
      }
      preference.aboveThreshold = crossed;
      pendingWrites.push(this.preferences.save(preference));
    }
    await Promise.all(pendingWrites);
  }
}

@EventsHandler(PortfolioGainThresholdCrossedEvent)
export class PersistPortfolioGainNotificationHandler implements IEventHandler<PortfolioGainThresholdCrossedEvent> {
  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
  ) {}

  async handle(event: PortfolioGainThresholdCrossedEvent) {
    const eventKey = `portfolio-gain-${event.ownerId}-${event.occurredAt.getTime()}`;
    await this.notifications.save(
      this.notifications.create({
        ownerId: event.ownerId,
        eventKey,
        type: 'PORTFOLIO_GAIN_THRESHOLD',
        title: 'portfolio.gainThreshold',
        data: {
          thresholdPercent: event.thresholdPercent,
          gainPercent: event.gainPercent,
          gainEur: event.gainEur,
        },
        readAt: null,
      }),
    );
  }
}

@EventsHandler(PortfolioGainThresholdCrossedEvent)
export class SendPortfolioGainEmailHandler implements IEventHandler<PortfolioGainThresholdCrossedEvent> {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(PortfolioAlertPreference)
    private readonly preferences: Repository<PortfolioAlertPreference>,
    private readonly sendPortfolioGainEmail: SendPortfolioGainEmail,
    @Inject(EXCHANGE_RATE_PROVIDER) private readonly exchangeRates: ExchangeRateProvider,
  ) {}

  async handle(event: PortfolioGainThresholdCrossedEvent) {
    const preference = await this.preferences.findOne({
      where: { ownerId: event.ownerId, enabled: true, emailEnabled: true },
    });
    if (!preference) return;
    const user = await this.users.findOne({
      where: { id: event.ownerId, active: true },
      select: { id: true, email: true, currency: true },
    });
    if (!user) return;
    try {
      let currency: 'EUR' | 'USD' = user.currency === 'USD' ? 'USD' : 'EUR';
      let eurUsdRate: number | undefined;
      if (currency === 'USD') {
        try {
          eurUsdRate = (await this.exchangeRates.getEurUsdRate()).rate;
        } catch {
          currency = 'EUR';
        }
      }
      await this.sendPortfolioGainEmail.execute({
        to: user.email,
        thresholdPercent: event.thresholdPercent,
        gainPercent: event.gainPercent,
        gainEur: event.gainEur,
        currency,
        ...(eurUsdRate ? { eurUsdRate } : {}),
      });
    } catch {
      // Email failure must not roll back the in-app notification or quote refresh.
      console.error('Portfolio threshold email could not be sent.');
    }
  }
}

@Module({
  imports: [
    CqrsModule,
    AuthModule,
    PricesModule,
    CurrencyModule,
    TypeOrmModule.forFeature([
      Notification,
      PortfolioAlertPreference,
      AppUser,
      Operation,
      OperationType,
      AssetQuote,
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    EvaluatePortfolioAlertsHandler,
    PersistPortfolioGainNotificationHandler,
    SendPortfolioGainEmailHandler,
    SendPortfolioGainEmail,
    SmtpEmailSender,
    { provide: EMAIL_SENDER, useExisting: SmtpEmailSender },
  ],
})
export class NotificationsModule {}
