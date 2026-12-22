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
} from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { IsBoolean, IsNumber, Max, Min } from 'class-validator';
import { Request } from 'express';
import { IsNull, Repository } from 'typeorm';
import { AuthModule, readSession, SessionGuard } from '../auth.module';
import { Operation } from '../operation.entity';
import { OperationType } from '../operation-type.entity';
import { AssetQuote } from '../asset-quote.entity';
import { AppUser } from '../user.entity';
import { CurrencyPresentationService } from '../currency/currency-presentation.service';
import { CurrencyModule } from '../currency/currency.module';
import { PricesModule } from '../prices.module';
import { Notification } from './notification.entity';
import { PortfolioAlertPreference } from './portfolio-alert-preference.entity';
import { SendPortfolioGainEmail } from './application/services/send-portfolio-gain-email';
import { EMAIL_SENDER } from './application/ports/email-sender';
import { SmtpEmailSender } from './infrastructure/smtp-email-sender';
import { NotificationOutboxWorker } from './infrastructure/outbox/notification-outbox-worker';
import { InboxMessage } from '../shared/infrastructure/inbox-message.entity';
import { OutboxMessage } from '../shared/infrastructure/outbox-message.entity';
import { EMAIL_DELIVERY_QUEUE } from './application/ports/email-delivery-queue';
import { TypeOrmEmailDeliveryQueue } from './infrastructure/outbox/typeorm-email-delivery-queue';

const isEmailDeliveryConfigured = () => {
  const host = process.env.SMTP_HOST?.trim().toLowerCase();
  const port = Number(process.env.SMTP_PORT ?? 587);
  const username = process.env.SMTP_USERNAME?.trim();
  const password = process.env.SMTP_PASSWORD;
  const authenticated = Boolean(username && password);
  const localMailpit = port === 1025 && ['localhost', '127.0.0.1', 'mailpit'].includes(host ?? '');
  return Boolean(
    host &&
    process.env.SMTP_FROM?.trim() &&
    (authenticated || localMailpit) &&
    Boolean(username) === Boolean(password),
  );
};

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
      emailConfigured: isEmailDeliveryConfigured(),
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
      emailConfigured: isEmailDeliveryConfigured(),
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

@Module({
  imports: [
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
      InboxMessage,
      OutboxMessage,
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationOutboxWorker,
    SendPortfolioGainEmail,
    SmtpEmailSender,
    TypeOrmEmailDeliveryQueue,
    { provide: EMAIL_SENDER, useExisting: SmtpEmailSender },
    { provide: EMAIL_DELIVERY_QUEUE, useExisting: TypeOrmEmailDeliveryQueue },
  ],
  exports: [EMAIL_SENDER, EMAIL_DELIVERY_QUEUE],
})
export class NotificationsModule {}
