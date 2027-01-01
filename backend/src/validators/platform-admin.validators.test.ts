import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPlatformAdminSchema,
  platformAdminLoginSchema,
  platformAuditListSchema,
  platformSchoolListSchema,
  resetPlatformAdminPasswordSchema,
} from './platform-admin.validators.js';

test('platform admin login normalizes email and rejects extra fields', () => {
  const valid = platformAdminLoginSchema.safeParse({
    email: ' Admin@Example.com ',
    password: 'a-valid-password',
  });
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.email, 'admin@example.com');

  assert.equal(
    platformAdminLoginSchema.safeParse({
      email: 'admin@example.com',
      password: 'a-valid-password',
      role: 'super_admin',
    }).success,
    false
  );
});

test('platform admin creation requires a 4 character initial password and valid role', () => {
  const input = {
    email: 'admin@example.com',
    full_name: 'Platform Admin',
    password: 'long-enough-password',
    role: 'support_admin',
  };
  assert.equal(createPlatformAdminSchema.safeParse(input).success, true);
  assert.equal(createPlatformAdminSchema.safeParse({ ...input, role: 'super_admin' }).success, true);
  assert.equal(createPlatformAdminSchema.safeParse({ ...input, password: 'abc' }).success, false);
  assert.equal(createPlatformAdminSchema.safeParse({ ...input, role: 'school_owner' }).success, false);
});

test('platform admin password reset requires 4 or more characters', () => {
  assert.equal(resetPlatformAdminPasswordSchema.safeParse({ password: '1234' }).success, true);
  assert.equal(resetPlatformAdminPasswordSchema.safeParse({ password: '123' }).success, false);
});

test('platform school filters default safely and reject oversized pages', () => {
  const defaults = platformSchoolListSchema.safeParse({});
  assert.equal(defaults.success, true);
  if (defaults.success) {
    assert.equal(defaults.data.status, 'all');
    assert.equal(defaults.data.page, 1);
    assert.equal(defaults.data.page_size, 25);
  }
  assert.equal(platformSchoolListSchema.safeParse({ page_size: '101' }).success, false);
  assert.equal(platformAuditListSchema.safeParse({ page: '0' }).success, false);
});
