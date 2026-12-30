export type PriceSnapshot = {
  prices: Record<string, number | null>;
  eurPrices?: Record<string, number | null>;
  displayPrices?: Record<string, number | null>;
  currency?: 'EUR' | 'USD';
  sourceCurrency?: 'EUR';
  exchangeRate?: number;
  updatedAt: string | null;
  unavailable?: boolean;
};

export type QuotePoint = { capturedAt: string; priceEur: number };
