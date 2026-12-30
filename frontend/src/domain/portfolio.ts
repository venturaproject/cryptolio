export type PortfolioHolding = {
  symbol: string;
  quantity: number;
  invested: number;
  averageCost: number;
  currentValue: number | null;
  gain: number | null;
  averageCostDifference: number | null;
  averageCostChangePercent: number | null;
  compositionAmount: number;
  compositionPercent: number;
};
