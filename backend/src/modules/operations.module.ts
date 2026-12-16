import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssetPreference } from './asset-preference.entity';
import { Operation } from './operation.entity';
import { OperationType } from './operation-type.entity';
import { AuthModule } from './auth.module';
import { PricesModule } from './prices.module';
import { HISTORICAL_MARKET_DATA_PROVIDER } from './prices/application/ports/historical-market-data.provider';
import type { HistoricalMarketDataProvider } from './prices/application/ports/historical-market-data.provider';
import { OperationsController } from './operations/http/operations.controller';
import { CurrencyModule } from './currency/currency.module';
import { OperationsUseCases } from './operations/application/operations.use-cases';
import { OPERATIONS_REPOSITORY } from './operations/application/ports/operations.repository';
import { OperationDemoSeed } from './operations/infrastructure/scheduling/operation-demo-seed';
import { TypeOrmOperationsRepository } from './operations/infrastructure/persistence/typeorm-operations.repository';
import {
  CreateOperationHandler,
  CreateOperationTypeHandler,
  DeleteOperationHandler,
  GetAssetPreferencesHandler,
  ImportPurchasesHandler,
  ListOperationTypesHandler,
  ListOperationsHandler,
  PreviewPurchaseImportHandler,
  SaveAssetPreferencesHandler,
  UpdateOperationHandler,
  UpdateOperationTypeHandler,
} from './operations/infrastructure/cqrs/operations.handlers';

@Module({
  imports: [
    CqrsModule,
    TypeOrmModule.forFeature([Operation, OperationType, AssetPreference]),
    AuthModule,
    PricesModule,
    CurrencyModule,
  ],
  controllers: [OperationsController],
  providers: [
    ListOperationsHandler,
    PreviewPurchaseImportHandler,
    ListOperationTypesHandler,
    GetAssetPreferencesHandler,
    SaveAssetPreferencesHandler,
    CreateOperationTypeHandler,
    UpdateOperationTypeHandler,
    CreateOperationHandler,
    ImportPurchasesHandler,
    UpdateOperationHandler,
    DeleteOperationHandler,
    OperationDemoSeed,
    TypeOrmOperationsRepository,
    {
      provide: OPERATIONS_REPOSITORY,
      useExisting: TypeOrmOperationsRepository,
    },
    {
      provide: OperationsUseCases,
      useFactory: (
        repository: TypeOrmOperationsRepository,
        historicalQuotes: HistoricalMarketDataProvider,
      ) => new OperationsUseCases(repository, historicalQuotes),
      inject: [OPERATIONS_REPOSITORY, HISTORICAL_MARKET_DATA_PROVIDER],
    },
  ],
})
export class OperationsModule {}
