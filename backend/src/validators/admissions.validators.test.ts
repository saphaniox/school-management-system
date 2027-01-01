import assert from 'node:assert/strict';
import test from 'node:test';
import { admissionCreateSchema, admissionReviewSchema, promotionSchema } from './admissions.validators.js';

test('admission application validates dates, contact fields, and desired class IDs', () => {
  const valid = { first_name: 'Mina', last_name: 'Ayo', date_of_birth: '2015-03-12', desired_class_id: 'a1b2c3d4-e5f6-4789-a123-123456789abc' };
  assert.equal(admissionCreateSchema.safeParse(valid).success, true);
  assert.equal(admissionCreateSchema.safeParse({ ...valid, date_of_birth: '2015-02-30' }).success, false);
  assert.equal(admissionCreateSchema.safeParse({ ...valid, guardian_email: 'bad-address' }).success, false);
});

test('admission application numbers are system-generated and cannot be supplied by clients', () => {
  const valid = { first_name: 'Mina', last_name: 'Ayo' };
  assert.equal(admissionCreateSchema.safeParse(valid).success, true);
  assert.equal(admissionCreateSchema.safeParse({ ...valid, application_no: 'CUSTOM-001' }).success, false);
});

test('admission review cannot directly mark an applicant as enrolled', () => {
  assert.equal(admissionReviewSchema.safeParse({ status: 'accepted' }).success, true);
  assert.equal(admissionReviewSchema.safeParse({ status: 'enrolled' }).success, false);
});

test('student promotion requires one or more valid students and a class or graduation', () => {
  const studentId = 'a1b2c3d4-e5f6-4789-a123-123456789abc';
  assert.equal(promotionSchema.safeParse({ student_ids: [studentId], target_class_id: studentId }).success, true);
  assert.equal(promotionSchema.safeParse({ student_ids: [studentId], graduate: true }).success, true);
  assert.equal(promotionSchema.safeParse({ student_ids: [], target_class_id: studentId }).success, false);
  assert.equal(promotionSchema.safeParse({ student_ids: [studentId] }).success, false);
});
