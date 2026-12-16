const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parsePurchasesCsv } = require('../../dist/modules/operations/application/purchases-csv');

test('parses comma-delimited purchase CSV with quoted commas in notes', () => {
  const parsed = parsePurchasesCsv(
    'date,symbol,quantity,unitPriceEur,feeEur,notes\n2026-01-02,BTC,0.5,90000,1.25,"exchange, spot"',
  );

  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.rows, [
    {
      line: 2,
      date: '2026-01-02',
      symbol: 'BTC',
      quantity: '0.5',
      unitPriceEur: '90000',
      feeEur: '1.25',
      notes: 'exchange, spot',
    },
  ]);
});

test('parses semicolon-delimited CSV and decimal commas', () => {
  const parsed = parsePurchasesCsv(
    'date;symbol;quantity;unitPriceEur;feeEur;notes\r\n2026-01-02;eth;0,25;2400,50;1,20;manual',
  );

  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.rows[0].symbol, 'ETH');
  assert.equal(parsed.rows[0].quantity, '0.25');
  assert.equal(parsed.rows[0].unitPriceEur, '2400.50');
  assert.equal(parsed.rows[0].feeEur, '1.20');
});

test('rejects missing and unknown headers and malformed quoted CSV', () => {
  assert.deepEqual(parsePurchasesCsv('symbol,quantity\nBTC,1').errors, [
    'CSV_REQUIRED_HEADERS_MISSING',
  ]);
  assert.deepEqual(
    parsePurchasesCsv('date,symbol,quantity,unitPriceEur,unexpected\n2026-01-02,BTC,1,1,x').errors,
    ['CSV_UNKNOWN_HEADER'],
  );
  assert.deepEqual(
    parsePurchasesCsv('date,symbol,quantity,unitPriceEur\n2026-01-02,BTC,1,"1').errors,
    ['CSV_QUOTES_UNCLOSED'],
  );
});

test('enforces input size and row count limits', () => {
  const tooLarge = parsePurchasesCsv('x'.repeat(150_001));
  assert.deepEqual(tooLarge.errors, ['CSV_TOO_LARGE']);

  const rows = Array.from({ length: 501 }, (_, index) => `2026-01-02,BTC,1,1,0,row ${index}`);
  const tooManyRows = parsePurchasesCsv(
    ['date,symbol,quantity,unitPriceEur,feeEur,notes', ...rows].join('\n'),
  );
  assert.deepEqual(tooManyRows.errors, ['CSV_TOO_MANY_ROWS']);
});
