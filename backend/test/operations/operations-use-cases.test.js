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

test('editing an operation can change its date while preserving its recorded price', async () => {
  const { useCases, saved, existingOperation } = createHarness();

  await useCases.update({ id: 'owner-1', isAdmin: false }, existingOperation.id, {
    date: '2026-01-03',
  });

  assert.equal(saved[0].date, '2026-01-03');
  assert.equal(saved[0].unitPriceEur, existingOperation.unitPriceEur);
  assert.equal(saved[0].priceQuoteSource, existingOperation.priceQuoteSource);
  assert.equal(saved[0].priceQuotedAt, existingOperation.priceQuotedAt);
});

test('editing an operation rejects an invalid date', async () => {
  const { useCases, existingOperation } = createHarness();

  await assert.rejects(
    useCases.update({ id: 'owner-1', isAdmin: false }, existingOperation.id, {
      date: '2026-02-30',
    }),
    (error) => error instanceof OperationsError && error.code === 'OPERATION_INPUT_INVALID',
  );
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

test('purchase CSV preview marks exact matches against existing operations as duplicates', async () => {
  const { useCases, existingOperation } = createHarness({
    findOperations: async () => [existingOperation],
    findTypes: async () => [{ code: 'buy', effect: 'BUY', ownerId: 'owner-1', isDefault: true }],
  });

  const preview = await useCases.previewPurchaseImport(
    { id: 'owner-1', isAdmin: false },
    [
      'date,symbol,quantity,unitPriceEur,feeEur,notes',
      '2026-01-01,BTC,2,100.00,0,',
      '2026-01-02,BTC,1,10,0,new purchase',
    ].join('\n'),
  );

  assert.equal(preview.validCount, 1);
  assert.equal(preview.duplicateCount, 1);
  assert.equal(preview.invalidCount, 0);
  assert.equal(preview.rows[0].duplicate, true);
});

test('purchase CSV import skips duplicates and stores new purchases with manual provenance', async () => {
  const imported = [];
  const { useCases, existingOperation } = createHarness({
    findOperations: async () => [existingOperation],
    findTypes: async () => [{ code: 'buy', effect: 'BUY', ownerId: 'owner-1', isDefault: true }],
    saveOperations: async (operations) => {
      imported.push(...operations);
      return operations;
    },
  });

  const result = await useCases.importPurchaseCsv(
    { id: 'owner-1', isAdmin: false },
    [
      'date,symbol,quantity,unitPriceEur,feeEur,notes',
      '2026-01-01,BTC,2,100.00,0,duplicate',
      '2026-01-02,ETH,0.5,2000,1.25,exchange import',
    ].join('\n'),
  );

  assert.deepEqual(result, { importedCount: 1, skippedDuplicates: 1 });
  assert.equal(imported[0].type, 'buy');
  assert.equal(imported[0].ownerId, 'owner-1');
  assert.equal(imported[0].symbol, 'ETH');
  assert.equal(imported[0].priceQuoteSource, 'manual');
  assert.equal(imported[0].priceQuotedAt, null);
});

test('purchase CSV import rejects invalid rows without writing a partial batch', async () => {
  let saveCalled = false;
  const { useCases } = createHarness({
    findOperations: async () => [],
    findTypes: async () => [{ code: 'buy', effect: 'BUY', ownerId: 'owner-1', isDefault: true }],
    saveOperations: async () => {
      saveCalled = true;
      return [];
    },
  });

  await assert.rejects(
    useCases.importPurchaseCsv(
      { id: 'owner-1', isAdmin: false },
      [
        'date,symbol,quantity,unitPriceEur,feeEur,notes',
        '2026-01-02,BTC,1,100,0,valid',
        'not-a-date,BTC,1,100,0,invalid',
      ].join('\n'),
    ),
    (error) => error instanceof OperationsError && error.code === 'OPERATION_IMPORT_INVALID',
  );
  assert.equal(saveCalled, false);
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
