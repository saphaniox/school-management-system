import { existsSync } from 'node:fs';
import path from 'node:path';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';

const maintenanceLockPath = path.join(path.resolve(env.RESTORE_JOBS_DIR), 'maintenance.lock');

export function isRestoreMaintenanceActive() {
  return existsSync(maintenanceLockPath);
}

export const restoreMaintenanceGate: RequestHandler = (req, res, next) => {
  if (!isRestoreMaintenanceActive()) {
    next();
    return;
  }
  if (
    req.path.startsWith('/platform/backups') ||
    req.path.startsWith('/platform-auth')
  ) {
    next();
    return;
  }
  res.status(503).json({ error: 'The service is temporarily in maintenance for a data restore. Please try again shortly.' });
};
