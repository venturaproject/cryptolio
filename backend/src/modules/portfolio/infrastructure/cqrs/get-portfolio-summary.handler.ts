import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetPortfolioSummary } from '../../application/use-cases/get-portfolio-summary';
import { GetPortfolioSummaryQuery } from '../../application/queries/get-portfolio-summary.query';

@QueryHandler(GetPortfolioSummaryQuery)
export class GetPortfolioSummaryHandler implements IQueryHandler<GetPortfolioSummaryQuery> {
  constructor(private readonly getPortfolioSummary: GetPortfolioSummary) {}

  execute(query: GetPortfolioSummaryQuery) {
    return this.getPortfolioSummary.execute(
      query.ownerId,
      query.includeAllOwners,
      query.activityMonths,
    );
  }
}
