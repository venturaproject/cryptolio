import { Controller, Get, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import { readSession, SessionGuard } from '../../auth.module';
import { GetPortfolioSummaryQuery } from '../application/queries/get-portfolio-summary.query';

@Controller('portfolio')
@UseGuards(SessionGuard)
export class PortfolioController {
  constructor(private readonly queries: QueryBus) {}

  @Get('summary')
  summary(@Req() request: Request) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return this.queries.execute(
      new GetPortfolioSummaryQuery(session.id, session.roles.includes('admin')),
    );
  }
}
