import app from './app.js';
import { env } from './config/env.js';
import { closeTenantPools } from './database/tenant-pools.js';
import { registryPool } from './database/registry-pool.js';
import { sendVisitorEngagementFollowups } from './services/notifications.service.js';

const server = app.listen(env.PORT, () => {
  console.info(`API listening on port ${env.PORT}`);
});
const visitorFollowupTimer = setInterval(() => {
  void sendVisitorEngagementFollowups().catch((error) => console.error('Visitor push follow-up processing failed.', error));
}, 60_000);
void sendVisitorEngagementFollowups().catch((error) => console.error('Visitor push follow-up processing failed.', error));

async function shutdown(signal: string) {
  console.info(`${signal} received; shutting down.`);
  clearInterval(visitorFollowupTimer);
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
