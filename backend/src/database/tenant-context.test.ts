import assert from 'node:assert/strict';
import test from 'node:test';
import { currentTenantContext, requireTenantContext, withTenantContext } from './tenant-context.js';

test('tenant context stays isolated across concurrent asynchronous work', async () => {
  const firstTenant = { id: 'school-one', schoolCode: 'AAAAAAAAAAAAAAAA', databaseName: 'school_one' };
  const secondTenant = { id: 'school-two', schoolCode: 'BBBBBBBBBBBBBBBB', databaseName: 'school_two' };

  const tenantIds = await Promise.all([
    withTenantContext(firstTenant, async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return requireTenantContext().id;
    }),
    withTenantContext(secondTenant, async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return requireTenantContext().id;
    }),
  ]);

  assert.deepEqual(tenantIds, ['school-one', 'school-two']);
  assert.equal(currentTenantContext(), undefined);
});

test('tenant database access fails closed without a tenant context', () => {
  assert.throws(() => requireTenantContext(), /authenticated tenant context/);
});
