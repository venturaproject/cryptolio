export const MARKET_DATA_PROVIDER = Symbol('MARKET_DATA_PROVIDER');

export interface MarketDataProvider {
  getEurQuotes(symbols: string[]): Promise<Map<string, number>>;
}
