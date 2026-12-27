import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateTax, convertToBaseCurrency } from './money.js';

test('currency conversion rounds to stored precision', () => {
  assert.equal(convertToBaseCurrency(100, 1.25), 125);
  assert.equal(convertToBaseCurrency(1.2345, 1.1), 1.358);
});

test('currency conversion rejects invalid amounts and rates', () => {
  assert.throws(() => convertToBaseCurrency(0, 1), RangeError);
  assert.throws(() => convertToBaseCurrency(10, Number.POSITIVE_INFINITY), RangeError);
});

test('tax calculations handle inclusive and exclusive prices', () => {
  assert.deepEqual(calculateTax(110, 10, true), { subtotal: 100, tax: 10, total: 110 });
  assert.deepEqual(calculateTax(100, 10, false), { subtotal: 100, tax: 10, total: 110 });
});
