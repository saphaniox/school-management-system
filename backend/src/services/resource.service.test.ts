import assert from 'node:assert/strict';
import test from 'node:test';
import { resourceDefinitions } from './resource-definitions.js';
import { parseResourceQuery } from './resource-query.js';
import { HttpError } from '../utils/http-error.js';

test('resource lists retain the existing default while supporting bounded pages', () => {
  const definition = resourceDefinitions.students!;
  assert.deepEqual(parseResourceQuery(definition, {}), {
    filters: {},
    orderBy: definition.orderBy,
    limit: 500,
    page: undefined,
    search: undefined,
  });
  assert.deepEqual(parseResourceQuery(definition, {
    class_id: 'a6bd3ed5-7561-46ad-b321-3bed5828ea51',
    page: '2',
    limit: '50',
    search: '  Amina  ',
  }), {
    filters: { class_id: 'a6bd3ed5-7561-46ad-b321-3bed5828ea51' },
    orderBy: definition.orderBy,
    limit: 50,
    page: 2,
    search: 'Amina',
  });
});

test('resource page and search parameters reject invalid or unsupported input', () => {
  const students = resourceDefinitions.students!;
  assert.throws(
    () => parseResourceQuery(students, { page: '0' }),
    (error: unknown) => error instanceof HttpError && error.status === 400
  );
  assert.throws(
    () => parseResourceQuery(students, { limit: '1001' }),
    (error: unknown) => error instanceof HttpError && error.status === 400
  );
  assert.throws(
    () => parseResourceQuery(resourceDefinitions.classes!, { search: 'Amina' }),
    (error: unknown) => error instanceof HttpError && error.status === 400
  );
});
