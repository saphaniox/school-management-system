import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteStudentPortalSchema } from './student-portal.validators.js';

test('portal invitations do not require a relationship label', () => {
  const result = inviteStudentPortalSchema.safeParse({
    student_id: 'a1b2c3d4-e5f6-4789-a123-123456789abc',
    email: 'parent@example.com',
    full_name: 'Student Guardian',
    role: 'parent',
    guardian_authorized: true,
  });
  assert.equal(result.success, true);
});
