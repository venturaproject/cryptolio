import type { PortfolioReadRepository } from '../ports/portfolio-read.repository';
import { calculatePortfolioSummary } from '../../domain/portfolio-summary';

export class GetPortfolioSummary {
  constructor(private readonly repository: PortfolioReadRepository) {}

  async execute(ownerId: string, includeAllOwners: boolean, now = new Date()) {
    const snapshot = await this.repository.findSnapshot(ownerId, includeAllOwners);
    return calculatePortfolioSummary(snapshot.operations, snapshot.types, snapshot.quotes, now);
  }
}
