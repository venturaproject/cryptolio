export type { PortfolioHolding } from '@/domain/portfolio';

export type AssetsTableRow = {
  symbol: string;
  name: string;
  logoUrl: string | null | undefined;
  marketPrice: number | null;
  averageCost: number | null;
  quantity: number | null;
  gain: number | null;
  averageCostDifference: number | null;
  averageCostChangePercent: number | null;
  currentValue: number | null;
};
