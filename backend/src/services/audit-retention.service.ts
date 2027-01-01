import { listTenantsForMaintenance } from '../database/tenant-registry.model.js';
import { withTenantContext } from '../database/tenant-context.js';
import { queryTenant } from '../database/tenant-pools.js';

let cleanupRunning = false;

export async function expireOldAuditHistory() {
  if (cleanupRunning) return;
  cleanupRunning = true;
  try {
    const tenants = await listTenantsForMaintenance();
    let failed = 0;
    for (const tenant of tenants) {
      try {
        await withTenantContext(tenant, async () => {
          await queryTenant("DELETE FROM audit_logs WHERE created_at < now() - interval '90 days'");
        });
      } catch (error) {
        failed += 1;
        console.error(`Audit history retention failed for school ${tenant.schoolCode}`, error);
      }
    }
    if (failed) console.error(`Audit history retention failed for ${failed} of ${tenants.length} schools.`);
  } catch (error) {
    console.error('Could not list schools for audit history retention.', error);
  } finally {
    cleanupRunning = false;
  }
}
