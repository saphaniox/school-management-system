import assert from 'node:assert/strict';
import test from 'node:test';
import { completePasswordResetSchema, registerSchema, requestPasswordResetSchema, signInSchema } from './auth.validators.js';

test('password recovery accepts current and legacy school codes and normalizes email', () => {
  const result = requestPasswordResetSchema.safeParse({
    school_code: 'a1b2c3d4e5',
    email: 'Owner@School.com',
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.school_code, 'A1B2C3D4E5');
    assert.equal(result.data.email, 'owner@school.com');
  }
});

test('password recovery rejects malformed codes and reset passwords shorter than 4 characters', () => {
  assert.equal(requestPasswordResetSchema.safeParse({ school_code: 'school', email: 'owner@school.com' }).success, false);
  assert.equal(completePasswordResetSchema.safeParse({
    school_code: 'A1B2C3D4E5',
    token: 'a'.repeat(43),
    password: '123',
  }).success, false);
  assert.equal(completePasswordResetSchema.safeParse({
    school_code: 'A1B2C3D4E5',
    token: 'a'.repeat(43),
    password: 'strong-password-123',
  }).success, true);
  assert.equal(completePasswordResetSchema.safeParse({
    school_code: 'A1B2C3D4E5',
    token: 'a'.repeat(43),
    password: '1234',
  }).success, true);
});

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

test('sign-in accepts and normalizes new five-character school codes', () => {
  const result = signInSchema.safeParse({
    school_code: 'ab2cd',
    email: 'owner@school.com',
    password: 'valid-password',
  });

  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.school_code, 'AB2CD');
  assert.equal(signInSchema.safeParse({ school_code: 'ab1cd', email: 'owner@school.com', password: 'valid-password' }).success, false);
  assert.equal(signInSchema.safeParse({ school_code: '50103', email: 'owner@school.com', password: 'valid-password' }).success, true);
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
    full_name: 'School Director',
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
    full_name: 'School Director',
    school_name: 'International School',
    country: 'Atlantis',
    currency: 'ZZZ',
    timezone: 'Mars/Olympus',
    preferred_language: 'xx',
  });

  assert.equal(result.success, false);
});
