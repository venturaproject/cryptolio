import type { Currency } from '@/domain/currency';
import type { PortfolioHolding } from '@/domain/portfolio';

export type PortfolioSummary = {
  currency?: Currency;
  sourceCurrency?: string;
  exchangeRate?: number;
  exchangeRateDate?: string | null;
  holdings: PortfolioHolding[];
  value: number;
  invested: number;
  change: number;
  changePercent: number;
  operationPriceChanges: Record<
    string,
    { purchasePrice: number; currentPrice: number; difference: number; percent: number }
  >;
  operationTotals: Record<string, number>;
  monthlyActivity: Array<{ key: string; buys: number; sells: number }>;
};
