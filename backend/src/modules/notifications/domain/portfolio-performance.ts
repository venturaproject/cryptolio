export type PortfolioOperation = {
  symbol: string;
  type: string;
  quantity: string | number;
  unitPriceEur: string | number;
  feeEur: string | number;
};

export type PortfolioReturn = {
  gainEur: number;
  gainPercent: number;
};

export function calculatePortfolioReturn(
  operations: PortfolioOperation[],
  effectByType: Map<string, 'BUY' | 'SELL'>,
  priceBySymbol: Map<string, number>,
): PortfolioReturn | null {
  const positions = new Map<string, { quantity: number; invested: number }>();
  for (const operation of operations) {
    const position = positions.get(operation.symbol) ?? { quantity: 0, invested: 0 };
    const quantity = Number(operation.quantity);
    const price = Number(operation.unitPriceEur);
    const fee = Number(operation.feeEur);
    const isBuy = effectByType.get(operation.type) === 'BUY' || operation.type === 'BUY';
    position.quantity += isBuy ? quantity : -quantity;
    position.invested += isBuy ? quantity * price + fee : -quantity * price;
    positions.set(operation.symbol, position);
  }

  let marketValue = 0;
  let invested = 0;
  for (const [symbol, position] of positions) {
    if (position.quantity <= 1e-10) continue;
    const price = priceBySymbol.get(symbol);
    if (price == null) return null;
    marketValue += position.quantity * price;
    invested += position.invested;
  }
  if (invested <= 0) return null;
  const gainEur = marketValue - invested;
  return { gainEur, gainPercent: (gainEur / Math.abs(invested)) * 100 };
}

export function crossedPortfolioThreshold(
  gainPercent: number,
  thresholdPercent: number,
  alreadyAbove: boolean,
) {
  return gainPercent >= thresholdPercent && !alreadyAbove;
}
