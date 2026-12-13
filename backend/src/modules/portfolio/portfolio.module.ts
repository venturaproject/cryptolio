import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Operation } from '../operation.entity';
import { OperationType } from '../operation-type.entity';
import { AssetQuote } from '../asset-quote.entity';
import { AuthModule } from '../auth.module';
import { GetPortfolioSummary } from './application/use-cases/get-portfolio-summary';
import { PORTFOLIO_READ_REPOSITORY } from './application/ports/portfolio-read.repository';
import { GetPortfolioSummaryHandler } from './infrastructure/cqrs/get-portfolio-summary.handler';
import { TypeOrmPortfolioReadRepository } from './infrastructure/persistence/typeorm-portfolio-read.repository';
import { PortfolioController } from './http/portfolio.controller';
import { CurrencyModule } from '../currency/currency.module';

@Module({
  imports: [
    CqrsModule,
    TypeOrmModule.forFeature([Operation, OperationType, AssetQuote]),
    AuthModule,
    CurrencyModule,
  ],
  controllers: [PortfolioController],
  providers: [
    GetPortfolioSummaryHandler,
    TypeOrmPortfolioReadRepository,
    {
      provide: PORTFOLIO_READ_REPOSITORY,
      useExisting: TypeOrmPortfolioReadRepository,
    },
    {
      provide: GetPortfolioSummary,
      useFactory: (repository: TypeOrmPortfolioReadRepository) =>
        new GetPortfolioSummary(repository),
      inject: [PORTFOLIO_READ_REPOSITORY],
    },
  ],
})
export class PortfolioModule {}
