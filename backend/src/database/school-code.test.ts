import assert from 'node:assert/strict';
import test from 'node:test';
import { createSchoolCode } from './school-code.js';

test('new school codes are five digits and never start with zero', () => {
  const code = createSchoolCode();
  assert.match(code, /^[1-9][0-9]{4}$/);
});
