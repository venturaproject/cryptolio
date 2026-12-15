const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  CoinGeckoMarketDataProvider,
} = require('../../dist/modules/prices/infrastructure/providers/coingecko-market-data.provider');

test('historical CoinGecko request formats the date for the public API', async () => {
  const originalFetch = global.fetch;
  let requestUrl;
  global.fetch = async (input) => {
    requestUrl = new URL(input);
    return {
      ok: true,
      json: async () => ({ market_data: { current_price: { eur: 1.25 } } }),
    };
  };
  const provider = new CoinGeckoMarketDataProvider({
    findOne: async () => ({
      value: [{ id: 'ripple', symbol: 'XRP' }],
    }),
  });

  try {
    const quote = await provider.getEurQuoteAt('XRP', '2025-12-15');

    assert.equal(requestUrl.searchParams.get('date'), '15-12-2025');
    assert.equal(quote.price, 1.25);
    assert.equal(quote.source, 'coingecko-daily');
  } finally {
    global.fetch = originalFetch;
  }
});
