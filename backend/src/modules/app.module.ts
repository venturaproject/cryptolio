import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { OperationsModule } from './operations.module';
import { PricesModule } from './prices.module';
import { Operation } from './operation.entity';
import { OperationType } from './operation-type.entity';
import { MarketCatalogCache } from './market-catalog-cache.entity';
import { AssetPreference } from './asset-preference.entity';
import { AssetQuote } from './asset-quote.entity';
import { AuthModule } from './auth.module';
import { AppUser } from './user.entity';
import { Role } from './role.entity';
import { Permission } from './permission.entity';
import { AdminModule } from './admin.module';
import { ScheduleModule } from '@nestjs/schedule';
import { NewsModule } from './news/news.module';
import { SystemSetting } from './system-setting.entity';
import { CqrsModule } from '@nestjs/cqrs';
import { Notification } from './notifications/notification.entity';
import { PortfolioAlertPreference } from './notifications/portfolio-alert-preference.entity';
import { NotificationsModule } from './notifications/notifications.module';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController],
  imports: [
    ScheduleModule.forRoot(),
    CqrsModule.forRoot(),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
      entities: [
        Operation,
        OperationType,
        MarketCatalogCache,
        AssetPreference,
        AssetQuote,
        AppUser,
        Role,
        Permission,
        SystemSetting,
        Notification,
        PortfolioAlertPreference,
      ],
      synchronize: process.env.NODE_ENV !== 'production',
      retryAttempts: 20,
      retryDelay: 2000,
    }),
    OperationsModule,
    PricesModule,
    AuthModule,
    AdminModule,
    NewsModule,
    NotificationsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
