const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CurrencyPresentationService,
} = require('../../dist/modules/currency/currency-presentation.service.js');

test('presents external API money values using the owner currency while preserving EUR source values', async () => {
  const service = new CurrencyPresentationService(
    {
      findOne: async () => ({ id: 'owner-1', currency: 'USD' }),
    },
    {
      getEurUsdRate: async () => ({ rate: 1.1 }),
    },
  );
  const context = await service.context('owner-1');

  const prices = service.prices({ prices: { BTC: 50000, ETH: null } }, context);
  assert.equal(prices.currency, 'USD');
  assert.equal(prices.prices.BTC, 55000);
  assert.equal(prices.eurPrices.BTC, 50000);

  const operation = service.operation(
    { unitPriceEur: '100', feeEur: '2', quantity: '3' },
    context,
  );
  assert.equal(operation.currency, 'USD');
  assert.equal(operation.unitPrice, 110);
  assert.equal(operation.fee, 2.2);
  assert.equal(operation.total, 332.2);
});

test('portfolio API includes converted display values and preserves canonical EUR fields', async () => {
  const service = new CurrencyPresentationService(
    { findOne: async () => ({ id: 'owner-1', currency: 'USD' }) },
    { getEurUsdRate: async () => ({ rate: 1.25 }) },
  );
  const context = await service.context('owner-1');
  const result = service.portfolio(
    {
      value: 100,
      invested: 80,
      change: 20,
      holdings: [
        {
          symbol: 'BTC',
          invested: 80,
          averageCost: 80,
          currentValue: 100,
          gain: 20,
          averageCostDifference: 20,
          compositionAmount: 100,
        },
      ],
      operationPriceChanges: {
        op1: { purchasePrice: 80, currentPrice: 100, difference: 20, percent: 25 },
      },
      operationTotals: { op1: 80 },
      monthlyActivity: [{ key: '2026-12', buys: 80, sells: 0 }],
    },
    context,
  );

  assert.equal(result.currency, 'USD');
  assert.equal(result.value, 125);
  assert.equal(result.holdings[0].gain, 25);
  assert.equal(result.eur.value, 100);
});
