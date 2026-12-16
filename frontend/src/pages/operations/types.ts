export type OperationsPageOperation = {
  id: string;
  type: string;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  unitPrice?: number;
  feeEur: string;
  notes: string;
  ownerId?: string | null;
  priceQuotedAt?: string | null;
  priceQuoteSource?: string | null;
};

export type OperationsPageType = {
  code: string;
  name: string;
  effect: 'BUY' | 'SELL';
  color: string | null;
  ownerId: string | null;
  isDefault: boolean;
};
