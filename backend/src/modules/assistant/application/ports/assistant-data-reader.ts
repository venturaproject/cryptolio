export const ASSISTANT_DATA_READER = Symbol('ASSISTANT_DATA_READER');

export type AssistantPortfolioSummary = {
  currency: 'EUR';
  quoteUpdatedAt: string | null;
  quoteDataUnavailable: boolean;
  value: number;
  invested: number;
  change: number;
  changePercent: number;
  holdings: Array<{
    symbol: string;
    quantity: number;
    invested: number;
    averageCost: number;
    currentValue: number | null;
    gain: number | null;
    averageCostChangePercent: number | null;
    compositionPercent: number;
  }>;
};

export type AssistantOperationList = {
  currency: 'EUR';
  operations: Array<{
    effect: 'BUY' | 'SELL' | 'TYPE_UNAVAILABLE';
    symbol: string;
    date: string;
    quantity: string;
    recordedUnitPriceEur: string;
    feeEur: string;
    priceQuotedAt: Date | string | null;
    priceQuoteSource: string | null;
  }>;
};

export type AssistantAssetQuotes = {
  currency: 'EUR';
  updatedAt: string | null;
  unavailable: boolean;
  prices: Record<string, number | string | null>;
  source: string;
};

export interface AssistantDataReader {
  getPortfolioSummary(userId: string): Promise<AssistantPortfolioSummary>;
  listOperations(
    userId: string,
    input: { symbol?: string; limit: number },
  ): Promise<AssistantOperationList>;
  getAssetQuotes(symbols: string[]): Promise<AssistantAssetQuotes>;
}
