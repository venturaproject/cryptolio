export type PortfolioOperation = {
  id: string;
  symbol: string;
  type: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  feeEur: string;
};

export type PortfolioOperationType = { code: string; effect: 'BUY' | 'SELL' };

export type PortfolioQuote = { symbol: string; priceEur: string | null };
export type PortfolioActivityMonths = 6 | 12 | 24 | 'all';

export type PortfolioSummary = {
  holdings: Array<{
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
  }>;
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

export function calculatePortfolioSummary(
  operations: PortfolioOperation[],
  types: PortfolioOperationType[],
  quotes: PortfolioQuote[],
  now: Date,
  activityMonths: PortfolioActivityMonths = 'all',
): PortfolioSummary {
  const effects = new Map(types.map(({ code, effect }) => [code, effect]));
  const positions = new Map<string, { quantity: number; invested: number }>();

  for (const operation of operations) {
    const position = positions.get(operation.symbol) ?? { quantity: 0, invested: 0 };
    const quantity = Number(operation.quantity);
    const unitPrice = Number(operation.unitPriceEur);
    const fee = Number(operation.feeEur);
    const effect = effects.get(operation.type) ?? (operation.type === 'BUY' ? 'BUY' : 'SELL');
    position.quantity += effect === 'BUY' ? quantity : -quantity;
    position.invested += effect === 'BUY' ? quantity * unitPrice + fee : -quantity * unitPrice;
    positions.set(operation.symbol, position);
  }

  const prices = new Map(
    quotes
      .filter((quote) => quote.priceEur !== null)
      .map((quote) => [quote.symbol, Number(quote.priceEur)]),
  );
  const operationPriceChanges: PortfolioSummary['operationPriceChanges'] = {};
  const operationTotals: PortfolioSummary['operationTotals'] = {};
  for (const operation of operations) {
    operationTotals[operation.id] =
      Number(operation.quantity) * Number(operation.unitPriceEur) + Number(operation.feeEur);
    const effect = effects.get(operation.type) ?? (operation.type === 'BUY' ? 'BUY' : 'SELL');
    const purchasePrice = Number(operation.unitPriceEur);
    const currentPrice = prices.get(operation.symbol);
    if (effect !== 'BUY' || currentPrice === undefined || purchasePrice <= 0) continue;
    const difference = currentPrice - purchasePrice;
    operationPriceChanges[operation.id] = {
      purchasePrice,
      currentPrice,
      difference,
      percent: (difference / purchasePrice) * 100,
    };
  }
  const holdings = [...positions]
    .filter(([, position]) => position.quantity > 1e-10)
    .map(([symbol, position]) => {
      const currentPrice = prices.get(symbol);
      const currentValue = currentPrice === undefined ? null : position.quantity * currentPrice;
      const averageCost = position.invested / position.quantity;
      return {
        symbol,
        quantity: position.quantity,
        invested: position.invested,
        averageCost,
        currentValue,
        gain: currentValue === null ? null : currentValue - position.invested,
        averageCostDifference: currentPrice === undefined ? null : currentPrice - averageCost,
        averageCostChangePercent:
          currentPrice === undefined || averageCost <= 0
            ? null
            : ((currentPrice - averageCost) / averageCost) * 100,
        compositionAmount: Math.max(0, currentValue === null ? position.invested : currentValue),
        compositionPercent: 0,
      };
    });

  const value = holdings.reduce((sum, holding) => sum + (holding.currentValue ?? 0), 0);
  const invested = holdings.reduce((sum, holding) => sum + holding.invested, 0);
  const change = value - invested;
  const compositionTotal = holdings.reduce((sum, holding) => sum + holding.compositionAmount, 0);
  for (const holding of holdings) {
    holding.compositionPercent =
      compositionTotal > 0 ? (holding.compositionAmount / compositionTotal) * 100 : 0;
  }

  const firstOperationMonth = operations.reduce(
    (earliest, operation) => {
      const key = operation.date.slice(0, 7);
      return key < earliest ? key : earliest;
    },
    `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`,
  );
  const [firstYear, firstMonth] = firstOperationMonth.split('-').map(Number);
  const monthCount =
    activityMonths === 'all'
      ? (now.getUTCFullYear() - firstYear) * 12 + now.getUTCMonth() - (firstMonth - 1) + 1
      : activityMonths;
  const monthlyActivity = Array.from({ length: monthCount }, (_, index) => {
    const month = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthCount + 1 + index, 1),
    );
    return {
      key: `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, '0')}`,
      buys: 0,
      sells: 0,
    };
  });
  const monthByKey = new Map(monthlyActivity.map((month) => [month.key, month]));
  for (const operation of operations) {
    const month = monthByKey.get(operation.date.slice(0, 7));
    if (!month) continue;
    const amount =
      Number(operation.quantity) * Number(operation.unitPriceEur) + Number(operation.feeEur);
    const effect = effects.get(operation.type) ?? (operation.type === 'BUY' ? 'BUY' : 'SELL');
    if (effect === 'BUY') month.buys += amount;
    else month.sells += amount;
  }

  return {
    holdings,
    value,
    invested,
    change,
    changePercent: invested ? (change / Math.abs(invested)) * 100 : 0,
    operationPriceChanges,
    operationTotals,
    monthlyActivity,
  };
}
