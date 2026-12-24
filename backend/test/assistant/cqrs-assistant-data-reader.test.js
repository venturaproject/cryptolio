const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  CqrsAssistantDataReader,
} = require('../../dist/modules/assistant/infrastructure/cqrs-assistant-data-reader');
const {
  TypeOrmOperationsRepository,
} = require('../../dist/modules/operations/infrastructure/persistence/typeorm-operations.repository');
const {
  ListAssistantOperationsQuery,
  ListOperationTypesQuery,
} = require('../../dist/modules/operations/application/operations.messages');
const {
  GetPortfolioSummaryQuery,
} = require('../../dist/modules/portfolio/application/queries/get-portfolio-summary.query');
const {
  GetAssetQuotesQuery,
} = require('../../dist/modules/prices/application/queries/get-asset-quotes.query');

test('assistant reader scopes operations to the authenticated user and omits notes and IDs', async () => {
  let receivedActor;
  const reader = new CqrsAssistantDataReader({
    execute: async (query) => {
      if (query instanceof ListOperationTypesQuery) {
        receivedActor = query.actor;
        return [{ code: 'private-operation-type-code', effect: 'BUY' }];
      }
      assert.ok(query instanceof ListAssistantOperationsQuery);
      receivedActor = query.actor;
      assert.equal(query.input.limit, 5);
      assert.equal(query.input.symbol, undefined);
      return [
        {
          id: 'private-id',
          ownerId: 'owner-1',
          type: 'private-operation-type-code',
          symbol: 'BTC',
          date: '2026-01-03',
          quantity: '2',
          unitPriceEur: '40000',
          feeEur: '1',
          notes: 'private note must not be sent',
          priceQuotedAt: '2026-01-03T00:00:00.000Z',
          priceQuoteSource: 'coingecko-daily',
        },
        {
          id: 'another-private-id',
          ownerId: 'owner-1',
          type: 'deleted-private-type-code',
          symbol: 'ETH',
          date: '2025-11-29',
          quantity: '0.5',
          unitPriceEur: '2000',
          feeEur: '2',
          notes: 'another private note',
          priceQuotedAt: null,
          priceQuoteSource: null,
        },
      ];
    },
  });

  const result = await reader.listOperations('owner-1', { limit: 5 });
  assert.deepEqual(receivedActor, { id: 'owner-1', isAdmin: false });
  assert.equal(JSON.stringify(result).includes('private-id'), false);
  assert.equal(JSON.stringify(result).includes('private-operation-type-code'), false);
  assert.equal(JSON.stringify(result).includes('deleted-private-type-code'), false);
  assert.equal(JSON.stringify(result).includes('private note'), false);
  assert.equal(result.operations.length, 2);
  assert.equal(result.operations[0].effect, 'BUY');
  assert.equal(result.operations[1].effect, 'TYPE_UNAVAILABLE');
});

test('assistant operation lookup is owner-scoped, bounded in SQL, and selects no notes or IDs', async () => {
  let findOptions;
  const repository = new TypeOrmOperationsRepository(
    {
      find: async (options) => {
        findOptions = options;
        return [
          {
            type: 'buy',
            symbol: 'BTC',
            date: '2026-01-03',
            quantity: '2',
            unitPriceEur: '40000',
            feeEur: '1',
          },
        ];
      },
    },
    {},
    {},
    {},
  );

  const result = await repository.findRecentOperationsForAssistant('owner-1', 'BTC', 100);
  assert.deepEqual(findOptions.where, { ownerId: 'owner-1', symbol: 'BTC' });
  assert.equal(findOptions.take, 20);
  assert.equal('notes' in findOptions.select, false);
  assert.equal('id' in findOptions.select, false);
  assert.deepEqual(result, [
    {
      type: 'buy',
      symbol: 'BTC',
      date: '2026-01-03',
      quantity: '2',
      unitPriceEur: '40000',
      feeEur: '1',
    },
  ]);
});

test('portfolio context strips internal operation maps and keeps quote timestamp', async () => {
  const reader = new CqrsAssistantDataReader({
    execute: async (query) => {
      if (query instanceof GetPortfolioSummaryQuery) {
        return {
          value: 10,
          invested: 8,
          change: 2,
          changePercent: 25,
          operationTotals: { 'private-id': 8 },
          operationPriceChanges: { 'private-id': { percent: 25 } },
          holdings: [
            {
              symbol: 'BTC',
              quantity: 1,
              invested: 8,
              averageCost: 8,
              currentValue: 10,
              gain: 2,
              averageCostChangePercent: 25,
              compositionPercent: 100,
            },
          ],
        };
      }
      assert.ok(query instanceof GetAssetQuotesQuery);
      return {
        currency: 'EUR',
        prices: { BTC: 10 },
        updatedAt: '2026-01-03T12:00:00.000Z',
        unavailable: false,
      };
    },
  });

  const result = await reader.getPortfolioSummary('owner-1');
  assert.equal(result.quoteUpdatedAt, '2026-01-03T12:00:00.000Z');
  assert.equal(JSON.stringify(result).includes('private-id'), false);
  assert.equal(result.holdings[0].symbol, 'BTC');
});
