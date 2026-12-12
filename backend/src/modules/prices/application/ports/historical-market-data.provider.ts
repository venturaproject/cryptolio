export const HISTORICAL_MARKET_DATA_PROVIDER = Symbol('HISTORICAL_MARKET_DATA_PROVIDER');

export type HistoricalEurQuote = {
  price: number;
  quotedAt: string;
  source: 'coingecko-spot' | 'coingecko-daily';
};

export interface HistoricalMarketDataProvider {
  getEurQuoteAt(symbol: string, date: string): Promise<HistoricalEurQuote>;
}
