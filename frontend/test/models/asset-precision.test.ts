import assert from 'node:assert/strict';
import test from 'node:test';
import { getOperationQuantityPrecision } from '../../src/domain/operation.ts';

test('uses the per-asset quantity precision when configured', () => {
  assert.equal(getOperationQuantityPrecision({ '*': 2, BTC: 8 }, 'BTC'), 8);
});

test('falls back to the default precision for assets without an override', () => {
  assert.equal(getOperationQuantityPrecision({ '*': 4, BTC: 8 }, 'ETH'), 4);
});

test('defaults to two decimals when no preference exists', () => {
  assert.equal(getOperationQuantityPrecision({}, 'ETH'), 2);
});
