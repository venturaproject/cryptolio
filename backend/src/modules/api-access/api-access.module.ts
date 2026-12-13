import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth.module';
import { ApiClient, ApiClientToken } from './api-client.entity';
import { ApiAccessController } from './api-access.controller';
import { ApiAccessService } from './api-access.service';
import {
  CreateApiClientHandler,
  IssueApiTokenHandler,
  ListAllApiClientsHandler,
  ListApiClientsHandler,
  RefreshApiTokenHandler,
  RevokeApiClientHandler,
  RevokeApiTokenHandler,
} from './api-access.handlers';
import { ApiClientAuthGuard } from './api-client-auth.guard';
import { ExternalApiAuthController } from './external-api-auth.controller';
import { ExternalApiController } from './external-api.controller';
import { AdminApiClientsController } from './admin-api-clients.controller';
import { AppUser } from '../user.entity';
import { CurrencyModule } from '../currency/currency.module';

@Module({
  imports: [
    CqrsModule,
    TypeOrmModule.forFeature([ApiClient, ApiClientToken, AppUser]),
    AuthModule,
    CurrencyModule,
  ],
  controllers: [
    ApiAccessController,
    AdminApiClientsController,
    ExternalApiAuthController,
    ExternalApiController,
  ],
  providers: [
    ApiAccessService,
    ApiClientAuthGuard,
    ListApiClientsHandler,
    ListAllApiClientsHandler,
    CreateApiClientHandler,
    RevokeApiClientHandler,
    IssueApiTokenHandler,
    RefreshApiTokenHandler,
    RevokeApiTokenHandler,
  ],
})
export class ApiAccessModule {}
