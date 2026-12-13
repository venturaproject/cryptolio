const assert = require('node:assert/strict');
const { test } = require('node:test');
const { FrankfurterExchangeRateProvider } = require('../../dist/modules/prices/infrastructure/providers/frankfurter-exchange-rate.provider');

test('exchange rate provider returns and caches a valid EUR/USD rate', async () => {
  const provider = new FrankfurterExchangeRateProvider();
  const originalFetch = global.fetch;
  let requests = 0;
  global.fetch = async () => {
    requests += 1;
    return {
      ok: true,
      json: async () => ({
        base: 'EUR',
        quote: 'USD',
        rate: 1.08,
        date: '2026-12-11',
      }),
    };
  };
  try {
    assert.deepEqual(await provider.getEurUsdRate(), {
      base: 'EUR',
      quote: 'USD',
      rate: 1.08,
      date: '2026-12-11',
      source: 'frankfurter',
    });
    await provider.getEurUsdRate();
    assert.equal(requests, 1);
  } finally {
    global.fetch = originalFetch;
  }
});

test('exchange rate provider rejects invalid responses', async () => {
  const provider = new FrankfurterExchangeRateProvider();
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ base: 'EUR', quote: 'USD', rate: Number.NaN, date: 'not-a-date' }),
  });
  try {
    await assert.rejects(provider.getEurUsdRate(), /invalid/i);
  } finally {
    global.fetch = originalFetch;
  }
});
