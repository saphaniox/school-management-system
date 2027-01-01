import assert from 'node:assert/strict';
import test from 'node:test';
import { studentMessageSchema } from './student-messages.validators.js';

test('student messages require a student, recipient, and bounded non-empty content', () => {
  const id = 'a1b2c3d4-e5f6-4789-a123-123456789abc';
  assert.equal(studentMessageSchema.safeParse({ student_id: id, recipient_id: id, body: 'Please confirm the meeting time.' }).success, true);
  assert.equal(studentMessageSchema.safeParse({ student_id: id, recipient_id: id, body: ' ' }).success, false);
  assert.equal(studentMessageSchema.safeParse({ student_id: id, recipient_id: id, body: 'x'.repeat(8001) }).success, false);
});
