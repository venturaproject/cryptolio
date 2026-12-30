export type { OperationRecord, OperationTypeRecord } from '@/domain/operation';

export type OperationTypeDraft = {
  name: string;
  effect: 'BUY' | 'SELL';
  color: string;
};

export type OperationFilterValues = {
  types: string[];
  symbols: string[];
  dateFrom: string;
  dateTo: string;
};

export type OperationEditorForm = {
  type: string;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  notes: string;
};

export type OperationEditorQuote = {
  priceEur: number;
  quotedAt: string;
  source: string;
};
