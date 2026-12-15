const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  OperationsUseCases,
} = require('../../dist/modules/operations/application/operations.use-cases');
const { OperationsError } = require('../../dist/modules/operations/application/operations.error');

function createHarness(overrides = {}) {
  const saved = [];
  const existingOperation = {
    id: 'operation-1',
    type: 'buy',
    ownerId: 'owner-1',
    symbol: 'BTC',
    date: '2026-01-01',
    quantity: '2',
    unitPriceEur: '100',
    priceQuotedAt: null,
    priceQuoteSource: null,
    feeEur: '0',
    notes: '',
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  const repository = {
    findType: async (code) =>
      code === 'buy'
        ? { code: 'buy', name: 'Compra', effect: 'BUY', color: null, ownerId: 'owner-1' }
        : null,
    findOperation: async () => existingOperation,
    allowedDecimals: async () => 4,
    saveOperation: async (operation) => {
      saved.push(operation);
      return operation;
    },
    ...overrides,
  };
  const quotes = {
    getEurQuoteAt: async () => ({
      price: 123.456789012345,
      quotedAt: '2026-01-01T00:00:00Z',
      source: 'coingecko-daily',
    }),
  };
  return { useCases: new OperationsUseCases(repository, quotes), saved, existingOperation };
}

test('create validates input in the application and persists a normalized quote-backed operation', async () => {
  const { useCases, saved } = createHarness();
  const operation = await useCases.create(
    { id: 'owner-1', isAdmin: false },
    {
      type: 'buy',
      symbol: 'btc',
      date: '2026-01-01',
      quantity: '1.2500',
      feeEur: '2.50',
      notes: 'test',
    },
  );

  assert.equal(operation.symbol, 'BTC');
  assert.equal(operation.quantity, '1.2500');
  assert.equal(operation.unitPriceEur, '123.456789012345');
  assert.equal(operation.feeEur, '2.5');
  assert.equal(saved.length, 1);
});

test('create rejects quantity precision beyond the owner preference', async () => {
  const { useCases } = createHarness({ allowedDecimals: async () => 2 });
  await assert.rejects(
    useCases.create(
      { id: 'owner-1', isAdmin: false },
      {
        type: 'buy',
        symbol: 'BTC',
        date: '2026-01-01',
        quantity: '1.234',
      },
    ),
    (error) => error instanceof OperationsError && error.code === 'OPERATION_INPUT_INVALID',
  );
});

test('create accepts a manually entered EUR price without requesting a market quote', async () => {
  const saved = [];
  const useCases = new OperationsUseCases(
    {
      findType: async () => ({
        code: 'buy',
        name: 'Compra',
        effect: 'BUY',
        ownerId: 'owner-1',
      }),
      allowedDecimals: async () => 4,
      saveOperation: async (operation) => {
        saved.push(operation);
        return operation;
      },
    },
    { getEurQuoteAt: async () => assert.fail('manual price should not request a quote') },
  );

  await useCases.create(
    { id: 'owner-1', isAdmin: false },
    {
      type: 'buy',
      symbol: 'BTC',
      date: '2025-01-01',
      quantity: '1',
      manualPrice: true,
      unitPriceEur: '95000.123456789',
    },
  );

  assert.equal(saved[0].unitPriceEur, '95000.123456789');
  assert.equal(saved[0].priceQuoteSource, 'manual');
  assert.equal(saved[0].priceQuotedAt, null);
});

test('editing an operation preserves its existing historical quote', async () => {
  const { useCases, saved, existingOperation } = createHarness();

  await useCases.update({ id: 'owner-1', isAdmin: false }, existingOperation.id, {
    quantity: '3',
  });

  assert.equal(saved[0].date, existingOperation.date);
  assert.equal(saved[0].unitPriceEur, existingOperation.unitPriceEur);
  assert.equal(saved[0].quantity, '3');
});

test('editing an operation can replace its price with a manual EUR amount', async () => {
  const { useCases, saved, existingOperation } = createHarness();

  await useCases.update({ id: 'owner-1', isAdmin: false }, existingOperation.id, {
    manualPrice: true,
    unitPriceEur: '125.75',
  });

  assert.equal(saved[0].unitPriceEur, '125.75');
  assert.equal(saved[0].priceQuoteSource, 'manual');
  assert.equal(saved[0].priceQuotedAt, null);
});

test('update hides operations belonging to another owner', async () => {
  const { existingOperation } = createHarness();
  const { useCases } = createHarness({
    findOperation: async () => ({ ...existingOperation, ownerId: 'other-owner' }),
  });
  await assert.rejects(
    useCases.update({ id: 'owner-1', isAdmin: false }, 'operation-1', { notes: 'unauthorized' }),
    (error) => error instanceof OperationsError && error.code === 'OPERATION_NOT_FOUND',
  );
});
