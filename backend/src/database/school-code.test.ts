import assert from 'node:assert/strict';
import test from 'node:test';
import { createSchoolCode } from './school-code.js';

test('new school codes are five readable uppercase letters or digits', () => {
  const code = createSchoolCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/);
  assert.equal(code.includes('I'), false);
  assert.equal(code.includes('O'), false);
});
