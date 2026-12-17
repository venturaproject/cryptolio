export class GetPortfolioSummaryQuery {
  constructor(
    readonly ownerId: string,
    readonly includeAllOwners: boolean,
    readonly activityMonths: 6 | 12 | 24 | 'all' = 'all',
  ) {}
}
