import app from './app.js';
import { env } from './config/env.js';
import { closeTenantPools } from './database/tenant-pools.js';
import { registryPool } from './database/registry-pool.js';
import { expireOldAuditHistory } from './services/audit-retention.service.js';

const retentionIntervalMs = 24 * 60 * 60 * 1000;
const retentionTimer = setInterval(() => void expireOldAuditHistory(), retentionIntervalMs);
retentionTimer.unref();
void expireOldAuditHistory();

const server = app.listen(env.PORT, () => {
  console.info(`API listening on port ${env.PORT}`);
});
async function shutdown(signal: string) {
  console.info(`${signal} received; shutting down.`);
  clearInterval(retentionTimer);
  server.close(async (error) => {
    if (error) {
      console.error('HTTP server shutdown failed', error);
      process.exitCode = 1;
    }
    await closeTenantPools();
    await registryPool.end();
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
