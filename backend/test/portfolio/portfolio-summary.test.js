const assert = require('node:assert/strict');
const { test } = require('node:test');
const { calculatePortfolioSummary } = require('../../dist/modules/portfolio/domain/portfolio-summary');

test('calculates holdings, performance, composition, and monthly activity', () => {
  const summary = calculatePortfolioSummary(
    [
      {
        id: 'buy-1',
        symbol: 'BTC',
        type: 'buy-custom',
        date: '2026-06-10',
        quantity: '10',
        unitPriceEur: '2',
        feeEur: '1',
      },
      {
        id: 'sell-1',
        symbol: 'BTC',
        type: 'sell-custom',
        date: '2026-06-12',
        quantity: '2',
        unitPriceEur: '3',
        feeEur: '0',
      },
    ],
    [
      { code: 'buy-custom', effect: 'BUY' },
      { code: 'sell-custom', effect: 'SELL' },
    ],
    [{ symbol: 'BTC', priceEur: '4' }],
    new Date('2026-06-15T12:00:00Z'),
  );

  assert.equal(summary.value, 32);
  assert.equal(summary.invested, 15);
  assert.equal(summary.change, 17);
  assert.equal(summary.changePercent, (17 / 15) * 100);
  assert.deepEqual(summary.operationTotals, { 'buy-1': 21, 'sell-1': 6 });
  assert.deepEqual(summary.holdings[0], {
    symbol: 'BTC',
    quantity: 8,
    invested: 15,
    averageCost: 1.875,
    currentValue: 32,
    gain: 17,
    averageCostDifference: 2.125,
    averageCostChangePercent: (2.125 / 1.875) * 100,
    compositionAmount: 32,
    compositionPercent: 100,
  });
  assert.deepEqual(
    summary.monthlyActivity.find(({ key }) => key === '2026-06'),
    { key: '2026-06', buys: 21, sells: 6 },
  );
  assert.equal(summary.monthlyActivity.length, 6);
});

test('keeps composition based on cost when a market quote is unavailable', () => {
  const summary = calculatePortfolioSummary(
    [
      {
        id: 'buy-eth',
        symbol: 'ETH',
        type: 'BUY',
        date: '2026-06-10',
        quantity: '2',
        unitPriceEur: '10',
        feeEur: '1',
      },
    ],
    [],
    [],
    new Date('2026-06-15T12:00:00Z'),
  );

  assert.equal(summary.holdings[0].currentValue, null);
  assert.equal(summary.holdings[0].gain, null);
  assert.equal(summary.holdings[0].averageCostDifference, null);
  assert.equal(summary.holdings[0].averageCostChangePercent, null);
  assert.equal(summary.holdings[0].compositionAmount, 21);
  assert.equal(summary.holdings[0].compositionPercent, 100);
  assert.equal(summary.value, 0);
});
