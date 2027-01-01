import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL ??= 'postgres://localhost/test';
process.env.TENANT_RUNTIME_SECRET ??= 'test-tenant-runtime-secret-with-32-chars';

const { sendPushCampaignSchema } = await import('./web-push.validators.js');

test('visitor push campaigns are a supported audience', () => {
  const result = sendPushCampaignSchema.safeParse({
    title: 'Welcome to Saptech',
    body: 'Explore school management features.',
    url: '/#/',
    target_audience: 'visitors',
  });
  assert.equal(result.success, true);
});

test('push campaign links must stay on the Saptech site', () => {
  const result = sendPushCampaignSchema.safeParse({
    title: 'Welcome to Saptech',
    body: 'Explore school management features.',
    url: '//outside.example',
    target_audience: 'visitors',
  });
  assert.equal(result.success, false);
});
