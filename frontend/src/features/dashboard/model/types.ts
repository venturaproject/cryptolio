import type { PortfolioHolding } from '@/domain/portfolio';

export type DashboardMonthlyActivity = {
  key: string;
  label: string;
  buys: number;
  sells: number;
};

export type DashboardPageProps = {
  error: string;
  value: number;
  invested: number;
  change: number;
  changePercent: number;
  operationCount: number;
  holdings: PortfolioHolding[];
  trackedSymbols: string[];
  quoteHistory: Record<string, Array<{ capturedAt: string; priceEur: number }>>;
  prices: Record<string, number | null>;
  operationsByMonth: DashboardMonthlyActivity[];
  activityMonths: 6 | 12 | 24 | 'all';
  onActivityMonthsChange: (months: 6 | 12 | 24 | 'all') => void;
  pricesRefreshing: boolean;
  formatCurrency: (value: number) => string;
  formatPortfolioCurrency: (value: number) => string;
  assetLogo: (symbol: string) => string | null | undefined;
  assetName: (symbol: string) => string;
  compositionColors: string[];
  onCreateOperation: () => void;
  onViewAssets: () => void;
  onRefreshPrices: () => void;
};
