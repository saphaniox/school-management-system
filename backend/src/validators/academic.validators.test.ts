import assert from 'node:assert/strict';
import test from 'node:test';
import { attendanceBatchSchema, paymentSchema } from './academic.validators.js';

const payment = {
  invoice_id: 'a1b2c3d4-e5f6-4789-a123-123456789abc',
  amount: 25.5,
  transaction_currency: 'eur',
  exchange_rate: 1.08,
  method: 'bank',
};

test('payment input normalizes ISO transaction currencies', () => {
  const result = paymentSchema.safeParse(payment);
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.transaction_currency, 'EUR');
});

test('payment input rejects unsupported currencies and excessive precision', () => {
  assert.equal(paymentSchema.safeParse({ ...payment, transaction_currency: 'ZZZ' }).success, false);
  assert.equal(paymentSchema.safeParse({ ...payment, amount: 10.12345 }).success, false);
});

test('attendance batches allow at most 1,000 unique students', () => {
  const rows = Array.from({ length: 1000 }, (_, index) => ({
    student_id: `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`,
    status: 'present' as const,
  }));
  const batch = {
    class_id: 'a1b2c3d4-e5f6-4789-a123-123456789abc',
    date: '2026-12-05',
    rows,
  };
  assert.equal(attendanceBatchSchema.safeParse(batch).success, true);
  assert.equal(attendanceBatchSchema.safeParse({ ...batch, rows: [...rows, {
    student_id: '00000000-0000-4000-8000-0000000003e8',
    status: 'present',
  }] }).success, false);
  assert.equal(attendanceBatchSchema.safeParse({ ...batch, rows: [rows[0], rows[0]] }).success, false);
});
