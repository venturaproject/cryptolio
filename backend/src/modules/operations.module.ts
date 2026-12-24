import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssetPreference } from './asset-preference.entity';
import { AppUser } from './user.entity';
import { Operation } from './operation.entity';
import { OperationType } from './operation-type.entity';
import { AuthModule } from './auth.module';
import { PricesModule } from './prices.module';
import { HISTORICAL_MARKET_DATA_PROVIDER } from './prices/application/ports/historical-market-data.provider';
import type { HistoricalMarketDataProvider } from './prices/application/ports/historical-market-data.provider';
import { OperationsController } from './operations/http/operations.controller';
import { CurrencyModule } from './currency/currency.module';
import { OperationsUseCases } from './operations/application/operations.use-cases';
import { SendOperationEmail } from './operations/application/send-operation-email';
import { GenerateOperationPdf } from './operations/application/generate-operation-pdf';
import { OperationPdfService } from './operations/application/operation-pdf-service';
import { OperationAuthorization } from './operations/application/operation-authorization';
import {
  OPERATION_PDF_GENERATOR,
  type OperationPdfGenerator,
} from './operations/application/ports/operation-pdf-generator';
import {
  OPERATION_EMAIL_TEMPLATE,
  type OperationEmailTemplate,
} from './operations/application/ports/operation-email-template';
import { OPERATIONS_REPOSITORY } from './operations/application/ports/operations.repository';
import { OperationDemoSeed } from './operations/infrastructure/scheduling/operation-demo-seed';
import { TypeOrmOperationsRepository } from './operations/infrastructure/persistence/typeorm-operations.repository';
import {
  CreateOperationHandler,
  CreateOperationTypeHandler,
  DeleteOperationHandler,
  GetAssetPreferencesHandler,
  ImportPurchasesHandler,
  ListAssistantOperationsHandler,
  ListOperationTypesHandler,
  ListOperationsHandler,
  PreviewPurchaseImportHandler,
  SaveAssetPreferencesHandler,
  UpdateOperationHandler,
  UpdateOperationTypeHandler,
  GenerateOperationPdfHandler,
} from './operations/infrastructure/cqrs/operations.handlers';
import { NotificationsModule } from './notifications/notifications.module';
import {
  EMAIL_DELIVERY_QUEUE,
  type EmailDeliveryQueue,
} from './notifications/application/ports/email-delivery-queue';
import { BrandedOperationEmailTemplate } from './operations/infrastructure/email/branded-operation-email-template';
import { PdfKitOperationPdfGenerator } from './operations/infrastructure/pdf/pdfkit-operation-pdf-generator';

@Module({
  imports: [
    CqrsModule,
    TypeOrmModule.forFeature([Operation, OperationType, AssetPreference, AppUser]),
    AuthModule,
    PricesModule,
    CurrencyModule,
    NotificationsModule,
  ],
  controllers: [OperationsController],
  providers: [
    OperationAuthorization,
    ListOperationsHandler,
    ListAssistantOperationsHandler,
    PreviewPurchaseImportHandler,
    ListOperationTypesHandler,
    GetAssetPreferencesHandler,
    SaveAssetPreferencesHandler,
    CreateOperationTypeHandler,
    UpdateOperationTypeHandler,
    GenerateOperationPdfHandler,
    CreateOperationHandler,
    ImportPurchasesHandler,
    UpdateOperationHandler,
    DeleteOperationHandler,
    OperationDemoSeed,
    {
      provide: SendOperationEmail,
      useFactory: (
        repository: TypeOrmOperationsRepository,
        emailDeliveryQueue: EmailDeliveryQueue,
        template: OperationEmailTemplate,
        pdfService: OperationPdfService,
        authorization: OperationAuthorization,
      ) =>
        new SendOperationEmail(repository, emailDeliveryQueue, template, pdfService, authorization),
      inject: [
        OPERATIONS_REPOSITORY,
        EMAIL_DELIVERY_QUEUE,
        OPERATION_EMAIL_TEMPLATE,
        OperationPdfService,
        OperationAuthorization,
      ],
    },
    {
      provide: OperationPdfService,
      useFactory: (repository: TypeOrmOperationsRepository, generator: OperationPdfGenerator) =>
        new OperationPdfService(repository, generator),
      inject: [OPERATIONS_REPOSITORY, OPERATION_PDF_GENERATOR],
    },
    {
      provide: GenerateOperationPdf,
      useFactory: (
        repository: TypeOrmOperationsRepository,
        pdfService: OperationPdfService,
        authorization: OperationAuthorization,
      ) => new GenerateOperationPdf(repository, pdfService, authorization),
      inject: [OPERATIONS_REPOSITORY, OperationPdfService, OperationAuthorization],
    },
    PdfKitOperationPdfGenerator,
    {
      provide: OPERATION_PDF_GENERATOR,
      useExisting: PdfKitOperationPdfGenerator,
    },
    BrandedOperationEmailTemplate,
    {
      provide: OPERATION_EMAIL_TEMPLATE,
      useExisting: BrandedOperationEmailTemplate,
    },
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
