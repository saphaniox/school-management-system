import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptStaffInvitationSchema, createStaffAccessSchema } from './staff-access.validators.js';

test('temporary passwords require 4 characters and only staff roles can be assigned', () => {
  assert.equal(
    createStaffAccessSchema.safeParse({
      method: 'temporary_password',
      role: 'teacher',
      password: '123',
    }).success,
    false
  );
  assert.equal(
    createStaffAccessSchema.safeParse({ method: 'temporary_password', role: 'teacher', password: '1234' }).success,
    true
  );
  assert.equal(
    createStaffAccessSchema.safeParse({
      method: 'email_invitation',
      role: 'school_owner',
    }).success,
    false
  );
});

test('invitations require a one-time token and a strong password', () => {
  assert.equal(
    acceptStaffInvitationSchema.safeParse({
      school_code: 'A1B2C3D4E5F6A7B8',
      token: 'too-short',
      password: 'long-enough-password',
    }).success,
    false
  );
  assert.equal(
    acceptStaffInvitationSchema.safeParse({
      school_code: 'A1B2C3D4E5F6A7B8',
      token: 'q'.repeat(43),
      password: 'long-enough-password',
    }).success,
    true
  );
});
