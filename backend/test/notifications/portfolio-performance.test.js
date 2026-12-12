const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculatePortfolioReturn,
  crossedPortfolioThreshold,
} = require('../../dist/modules/notifications/domain/portfolio-performance.js');

test('calculates return including buy fees against the current quote', () => {
  const result = calculatePortfolioReturn(
    [
      {
        symbol: 'BTC',
        type: 'BUY',
        quantity: '2',
        unitPriceEur: '100',
        feeEur: '2',
      },
    ],
    new Map([['BUY', 'BUY']]),
    new Map([['BTC', 120]]),
  );

  assert.deepEqual(result, { gainEur: 38, gainPercent: (38 / 202) * 100 });
});

test('does not evaluate a portfolio if an open position has no quote', () => {
  const result = calculatePortfolioReturn(
    [
      {
        symbol: 'ETH',
        type: 'BUY',
        quantity: '1',
        unitPriceEur: '100',
        feeEur: '0',
      },
    ],
    new Map([['BUY', 'BUY']]),
    new Map(),
  );

  assert.equal(result, null);
});

test('only reports an upward crossing, not every refresh above threshold', () => {
  assert.equal(crossedPortfolioThreshold(5, 5, false), true);
  assert.equal(crossedPortfolioThreshold(6, 5, true), false);
  assert.equal(crossedPortfolioThreshold(4.99, 5, false), false);
});
