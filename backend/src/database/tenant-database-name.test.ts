import assert from 'node:assert/strict';
import test from 'node:test';
import { createTenantDatabaseName, tenantDatabaseNameMatchesId } from './tenant-database-name.js';

test('tenant database names include a short safe school name and the full unique school ID', () => {
  const id = 'a1b2c3d4-e5f6-7890-abcd-1234567890ef';
  const databaseName = createTenantDatabaseName('St. Mary’s Secondary School', id);
  assert.equal(databaseName, 'school_st_mary_s_secondary_a1b2c3d4e5f67890abcd1234567890ef');
  assert.equal(databaseName.length <= 63, true);
  assert.equal(tenantDatabaseNameMatchesId(databaseName, id), true);
});

test('tenant database names fall back safely for names without ASCII letters or digits', () => {
  const databaseName = createTenantDatabaseName('學校', 'a1b2c3d4-e5f6-7890-abcd-1234567890ef');
  assert.equal(databaseName, 'school_school_a1b2c3d4e5f67890abcd1234567890ef');
});
