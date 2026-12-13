const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  GetAssetCatalog,
} = require('../../dist/modules/prices/application/use-cases/get-asset-catalog');

const coin = { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', imageUrl: null };

test('asset catalog returns fresh cached data without calling the market provider', async () => {
  const updatedAt = new Date();
  const useCase = new GetAssetCatalog(
    { findCatalog: async () => ({ coins: [coin], updatedAt }) },
    { fetchCatalog: async () => assert.fail('fresh cache should be used') },
  );

  const result = await useCase.execute();
  assert.deepEqual(result, { coins: [coin], updatedAt });
});

test('asset catalog falls back to stale cached data when the provider is unavailable', async () => {
  const updatedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const useCase = new GetAssetCatalog(
    { findCatalog: async () => ({ coins: [coin], updatedAt }) },
    {
      fetchCatalog: async () => {
        throw new Error('provider unavailable');
      },
    },
  );

  const result = await useCase.execute();
  assert.deepEqual(result, { coins: [coin], updatedAt, stale: true });
});

test('asset catalog refreshes expired cache data through its provider and repository', async () => {
  let saved;
  const useCase = new GetAssetCatalog(
    {
      findCatalog: async () => ({
        coins: [coin],
        updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      }),
      saveCatalog: async (coins) => {
        saved = coins;
        return { coins, updatedAt: new Date() };
      },
    },
    {
      fetchCatalog: async () => [
        coin,
        { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', imageUrl: null },
      ],
    },
  );

  const result = await useCase.execute();
  assert.equal(saved.length, 2);
  assert.equal(result.coins.length, 2);
  assert.equal(result.stale, undefined);
});
