import assert from 'node:assert/strict';
import test from 'node:test';
import { formatStudentId, schoolInitials } from './student-id.js';

test('student ID prefixes use the school name initials', () => {
  assert.equal(schoolInitials("St. Mary's International School"), 'SMIS');
  assert.equal(schoolInitials('École Lumière'), 'ÉL');
});

test('student IDs use four digits and expand when the sequence exceeds 9999', () => {
  assert.equal(formatStudentId('SMIS', 1n), 'SMIS0001');
  assert.equal(formatStudentId('SMIS', 10000n), 'SMIS10000');
});
