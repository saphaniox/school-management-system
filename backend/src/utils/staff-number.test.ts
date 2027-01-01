import assert from 'node:assert/strict';
import test from 'node:test';
import { canEditStaffNumber, nextStaffNumber } from './staff-number.js';

test('staff numbers start at STF-0001 and increase from existing generated numbers', () => {
  assert.equal(nextStaffNumber(), 'STF-0001');
  assert.equal(nextStaffNumber(null), 'STF-0001');
  assert.equal(nextStaffNumber('STF-0009'), 'STF-0010');
  assert.equal(nextStaffNumber('stf-9999'), 'STF-10000');
});

test('only director-role and admin-role accounts can edit staff numbers', () => {
  assert.equal(canEditStaffNumber('school_owner'), true);
  assert.equal(canEditStaffNumber('school_admin'), true);
  assert.equal(canEditStaffNumber('headteacher'), false);
  assert.equal(canEditStaffNumber('teacher'), false);
});
