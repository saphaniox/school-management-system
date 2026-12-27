import assert from 'node:assert/strict';
import test from 'node:test';
import { registerSchema, signInSchema } from './auth.validators.js';

test('sign-in requires and normalizes a school code', () => {
  const result = signInSchema.safeParse({
    school_code: 'a1b2c3d4e5f6a7b8',
    email: 'Owner@School.com',
    password: 'valid-password',
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.school_code, 'A1B2C3D4E5F6A7B8');
    assert.equal(result.data.email, 'owner@school.com');
  }
});

test('sign-in accepts school codes issued before the longer code format', () => {
  const result = signInSchema.safeParse({
    school_code: 'a1b2c3d4e5',
    email: 'owner@school.com',
    password: 'valid-password',
  });

  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.school_code, 'A1B2C3D4E5');
});

test('sign-in rejects malformed school codes', () => {
  assert.equal(
    signInSchema.safeParse({
      school_code: 'not-a-code',
      email: 'owner@school.com',
      password: 'valid-password',
    }).success,
    false
  );
});

test('school registration accepts international country names and ISO currencies', () => {
  const result = registerSchema.safeParse({
    email: 'owner@school.com',
    password: 'valid-password',
    full_name: 'School Owner',
    school_name: 'International School',
    country: 'New Zealand',
    currency: 'nzd',
    timezone: 'Pacific/Auckland',
    preferred_language: 'en',
  });

  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.currency, 'NZD');
});

test('school registration rejects unknown countries and currency codes', () => {
  const result = registerSchema.safeParse({
    email: 'owner@school.com',
    password: 'valid-password',
    full_name: 'School Owner',
    school_name: 'International School',
    country: 'Atlantis',
    currency: 'ZZZ',
    timezone: 'Mars/Olympus',
    preferred_language: 'xx',
  });

  assert.equal(result.success, false);
});
