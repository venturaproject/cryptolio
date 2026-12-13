import { Controller, Get, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import { readSession, SessionGuard } from '../../auth.module';
import { GetPortfolioSummaryQuery } from '../application/queries/get-portfolio-summary.query';
import { CurrencyPresentationService } from '../../currency/currency-presentation.service';

@Controller('portfolio')
@UseGuards(SessionGuard)
export class PortfolioController {
  constructor(
    private readonly queries: QueryBus,
    private readonly currencyPresentation: CurrencyPresentationService,
  ) {}

  @Get('summary')
  async summary(@Req() request: Request) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    const [summary, currency] = await Promise.all([
      this.queries.execute(
        new GetPortfolioSummaryQuery(session.id, session.roles.includes('admin')),
      ),
      this.currencyPresentation.context(session.id),
    ]);
    return this.currencyPresentation.portfolio(
      summary as unknown as Parameters<CurrencyPresentationService['portfolio']>[0],
      currency,
    );
  }
}
