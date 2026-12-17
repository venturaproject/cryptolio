import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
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
  async summary(@Req() request: Request, @Query('months') months = 'all') {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    const activityMonths = months === 'all' ? 'all' : Number(months);
    if (
      activityMonths !== 'all' &&
      activityMonths !== 6 &&
      activityMonths !== 12 &&
      activityMonths !== 24
    ) {
      throw new BadRequestException('PORTFOLIO_ACTIVITY_MONTHS_INVALID');
    }
    const [summary, currency] = await Promise.all([
      this.queries.execute(
        new GetPortfolioSummaryQuery(
          session.id,
          session.roles.includes('admin'),
          activityMonths as 6 | 12 | 24 | 'all',
        ),
      ),
      this.currencyPresentation.context(session.id),
    ]);
    return this.currencyPresentation.portfolio(
      summary as unknown as Parameters<CurrencyPresentationService['portfolio']>[0],
      currency,
    );
  }
}
