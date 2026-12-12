export class AssetQuotesRefreshedEvent {
  constructor(public readonly symbols: string[]) {}
}
