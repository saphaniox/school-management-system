import assert from 'node:assert/strict';
import test from 'node:test';
import {
  libraryBookSchema,
  libraryFinePaymentSchema,
  libraryIssueSchema,
  librarySettingsSchema,
  libraryReservationSchema,
} from './library.validators.js';

test('book catalog requires only a title and defaults omitted copy count', () => {
  const result = libraryBookSchema.safeParse({ title: 'The Hobbit' });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.author, undefined);
    assert.equal(result.data.total_copies, 1);
  }
});

test('book checkout does not require an explicit due date', () => {
  const id = 'a1b2c3d4-e5f6-4789-a123-123456789abc';
  const result = libraryIssueSchema.safeParse({ book_id: id, student_id: id });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.due_date, undefined);
});

test('library circulation settings enforce school-configured limits', () => {
  const settings = { loan_period_days: 21, max_renewals: 2, daily_fine: 0.5, max_books_per_student: 6 };
  assert.equal(librarySettingsSchema.safeParse(settings).success, true);
  assert.equal(librarySettingsSchema.safeParse({ ...settings, loan_period_days: 0 }).success, false);
  assert.equal(librarySettingsSchema.safeParse({ ...settings, max_renewals: 11 }).success, false);
});

test('library reservations require UUID records and fine payments reject zero values', () => {
  const id = 'a1b2c3d4-e5f6-4789-a123-123456789abc';
  assert.equal(libraryReservationSchema.safeParse({ book_id: id, student_id: id }).success, true);
  assert.equal(libraryReservationSchema.safeParse({ book_id: 'invalid', student_id: id }).success, false);
  assert.equal(libraryFinePaymentSchema.safeParse({ amount: 1 }).success, true);
  assert.equal(libraryFinePaymentSchema.safeParse({ amount: 0 }).success, false);
});
