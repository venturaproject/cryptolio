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
    6,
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

test('monthly activity includes earlier operations when a longer period is requested', () => {
  const summary = calculatePortfolioSummary(
    [
      {
        id: 'buy-xrp',
        symbol: 'XRP',
        type: 'BUY',
        date: '2026-01-22',
        quantity: '305',
        unitPriceEur: '2.885331347729',
        feeEur: '0',
      },
    ],
    [],
    [],
    new Date('2026-12-17T12:00:00Z'),
    12,
  );

  assert.equal(summary.monthlyActivity.length, 12);
  assert.deepEqual(summary.monthlyActivity[0], {
    key: '2026-01',
    buys: 305 * 2.885331347729,
    sells: 0,
  });
  assert.deepEqual(summary.monthlyActivity.at(-1), {
    key: '2026-12',
    buys: 0,
    sells: 0,
  });
});

test('monthly activity defaults to all history from the first operation', () => {
  const summary = calculatePortfolioSummary(
    [
      {
        id: 'buy-xrp',
        symbol: 'XRP',
        type: 'BUY',
        date: '2026-01-22',
        quantity: '305',
        unitPriceEur: '2',
        feeEur: '0',
      },
    ],
    [],
    [],
    new Date('2026-12-17T12:00:00Z'),
  );

  assert.equal(summary.monthlyActivity.length, 12);
  assert.equal(summary.monthlyActivity[0].key, '2026-01');
  assert.equal(summary.monthlyActivity.at(-1).key, '2026-12');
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
