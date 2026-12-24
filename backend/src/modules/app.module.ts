import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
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
import { RateLimitBucket } from './rate-limit-bucket.entity';
import { PostgresThrottlerStorage } from './postgres-throttler-storage';
import { RateLimitCleanupService } from './rate-limit-cleanup.service';
import { AssetQuoteHistory } from './asset-quote-history.entity';
import { PortfolioModule } from './portfolio/portfolio.module';
import { ApiAccessModule } from './api-access/api-access.module';
import { ApiClient, ApiClientToken } from './api-access/api-client.entity';
import { McpOAuthAuthorization, McpOAuthClient, McpOAuthToken } from './mcp/mcp-oauth.entity';
import { McpModule } from './mcp/mcp.module';
import { OutboxMessage } from './shared/infrastructure/outbox-message.entity';
import { InboxMessage } from './shared/infrastructure/inbox-message.entity';
import { UserAuditEvent } from './user-audit.entity';
import { AssistantModule } from './assistant/assistant.module';

@Module({
  controllers: [HealthController],
  imports: [
    ScheduleModule.forRoot(),
    CqrsModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [DataSource],
      useFactory: (dataSource: DataSource) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
        storage: new PostgresThrottlerStorage(dataSource),
      }),
    }),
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
        RateLimitBucket,
        AssetQuoteHistory,
        ApiClient,
        ApiClientToken,
        McpOAuthClient,
        McpOAuthAuthorization,
        McpOAuthToken,
        OutboxMessage,
        InboxMessage,
        UserAuditEvent,
      ],
      synchronize: process.env.NODE_ENV !== 'production',
      retryAttempts: 20,
      retryDelay: 2000,
    }),
    OperationsModule,
    PortfolioModule,
    ApiAccessModule,
    McpModule,
    PricesModule,
    AuthModule,
    AdminModule,
    NewsModule,
    NotificationsModule,
    AssistantModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }, RateLimitCleanupService],
})
export class AppModule {}
