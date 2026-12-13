import type {
  PortfolioOperation,
  PortfolioOperationType,
  PortfolioQuote,
} from '../../domain/portfolio-summary';

export const PORTFOLIO_READ_REPOSITORY = Symbol('PORTFOLIO_READ_REPOSITORY');

export interface PortfolioReadRepository {
  findSnapshot(
    ownerId: string,
    includeAllOwners: boolean,
  ): Promise<{
    operations: PortfolioOperation[];
    types: PortfolioOperationType[];
    quotes: PortfolioQuote[];
  }>;
}
