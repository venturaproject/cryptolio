export class GetPortfolioSummaryQuery {
  constructor(
    readonly ownerId: string,
    readonly includeAllOwners: boolean,
  ) {}
}
