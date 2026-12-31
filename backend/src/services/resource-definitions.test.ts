import assert from 'node:assert/strict';
import test from 'node:test';
import { parseResourceBody, resourceDefinitions } from './resource-definitions.js';
import { HttpError } from '../utils/http-error.js';
import { teacherResourceScope } from './resource-access.js';

test('create payloads cannot choose a tenant or record ID', () => {
  assert.throws(
    () => parseResourceBody('students', {
      id: '2ac6c5a5-05f0-4c62-9c7d-71d8f6190fe0',
      school_id: 'a6bd3ed5-7561-46ad-b321-3bed5828ea51',
      first_name: 'Amina',
      last_name: 'Kato',
    }, true)
  );
});

test('creation validates required fields and returns an explicit client error', () => {
  assert.throws(
    () => parseResourceBody('students', { last_name: 'Kato' }, true),
    (error: unknown) => error instanceof HttpError && error.status === 400
  );
});

test('finance records and student personal data have role-scoped access', () => {
  assert.equal(resourceDefinitions.invoices!.readRoles.includes('teacher'), false);
  assert.equal(resourceDefinitions.students!.readRoles.includes('parent'), false);
  assert.equal(resourceDefinitions.invoices!.readRoles.includes('bursar'), true);
});

test('teachers can only read class records assigned to their staff account', () => {
  assert.match(teacherResourceScope('students') ?? '', /assigned_staff\.user_id = \$2/);
  assert.match(teacherResourceScope('attendance') ?? '', /assigned_class\.id/);
  assert.match(teacherResourceScope('marks') ?? '', /assigned_student\.class_id/);
  assert.equal(teacherResourceScope('invoices'), undefined);
  assert.equal(resourceDefinitions.students!.writeRoles.includes('teacher'), false);
  assert.equal(resourceDefinitions.students!.writeRoles.includes('bursar'), false);
  assert.equal(resourceDefinitions.users!.readRoles.includes('teacher'), false);
  assert.equal(resourceDefinitions.users!.readRoles.includes('bursar'), false);
  assert.equal(resourceDefinitions.students!.readRoles.includes('bursar'), true);
});

test('fee amounts accept four decimal places but reject finer precision', () => {
  assert.equal(
    parseResourceBody('fee-structures', { title: 'Tuition', amount: 25.1254 }, true)?.amount,
    25.1254
  );
  assert.throws(() => parseResourceBody('fee-structures', { title: 'Tuition', amount: 25.12345 }, true));
});
