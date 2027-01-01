import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import resourceRoutes from './routes/resource.routes.js';
import schoolRoutes from './routes/school.routes.js';
import academicRoutes from './routes/academic.routes.js';
import fileRoutes from './routes/files.routes.js';
import staffAccessRoutes from './routes/staff-access.routes.js';
import platformAdminAuthRoutes from './routes/platform-admin-auth.routes.js';
import platformAdminRoutes from './routes/platform-admin.routes.js';
import studentPortalRoutes from './routes/student-portal.routes.js';
import { errorHandler } from './middleware/error-handler.js';
import { requireTrustedOrigin } from './middleware/require-origin.js';
import { registryPool } from './database/registry-pool.js';
import { receiveEmailWebhook } from './controllers/email-webhook.controller.js';
import notificationsRoutes from './routes/notifications.routes.js';
import newsletterRoutes from './routes/newsletter.routes.js';
import studentLifecycleRoutes from './routes/student-lifecycle.routes.js';
import supportRequestsRoutes from './routes/support-requests.routes.js';
import libraryRoutes from './routes/library.routes.js';
import admissionsRoutes from './routes/admissions.routes.js';
import studentMessagesRoutes from './routes/student-messages.routes.js';
import { isRestoreMaintenanceActive, restoreMaintenanceGate } from './middleware/restore-maintenance.js';

const app = express();
app.set('trust proxy', env.TRUST_PROXY);
app.disable('x-powered-by');
app.use(helmet());
app.use(compression({ level: 5, threshold: 1_024 }));
app.use(cors({
  origin: env.CLIENT_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-Backup-Status-Token'],
  exposedHeaders: ['Content-Disposition'],
}));
app.use(cookieParser());
app.post('/api/webhooks/email/:provider', express.raw({ type: 'application/json', limit: '128kb' }), receiveEmailWebhook);
app.use(express.json({ limit: '1mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api', requireTrustedOrigin);

app.get('/', async (_req, res) => {
  try {
    await registryPool.query('SELECT 1 FROM tenants LIMIT 0');
    res.json({
      message: 'Welcome to Sapsms (Saptech School Management System).',
      status: 'ok',
      health: '/api/health',
    });
  } catch {
    res.status(503).json({
      message: 'Welcome to Sapsms (Saptech School Management System).',
      status: 'degraded',
      health: '/api/health',
    });
  }
});

app.get('/api/health/live', (_req, res) => res.json({ status: 'ok', uptime_seconds: Math.floor(process.uptime()) }));
const readiness: express.RequestHandler = async (_req, res) => {
  if (isRestoreMaintenanceActive()) {
    res.json({ status: 'maintenance', checked_at: new Date().toISOString(), checks: [] });
    return;
  }
  const checks: Array<{ id: string; status: 'ok' | 'error' }> = [];
  try {
    await registryPool.query('SELECT 1 FROM tenants LIMIT 0');
    await registryPool.query('SELECT 1 FROM schema_migrations LIMIT 0');
    checks.push({ id: 'registry_database_and_migrations', status: 'ok' });
  } catch {
    checks.push({ id: 'registry_database_and_migrations', status: 'error' });
  }
  const ok = checks.every((check) => check.status === 'ok');
  res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', checked_at: new Date().toISOString(), checks });
};
app.get('/api/health/ready', readiness);
app.get('/api/health', readiness);
app.use('/api', restoreMaintenanceGate);
app.use('/api/auth', authRoutes);
app.use('/api/platform-auth', platformAdminAuthRoutes);
app.use('/api/platform', platformAdminRoutes);
app.use('/api/portal', studentPortalRoutes);
app.use('/api/students', studentLifecycleRoutes);
app.use('/api/support', supportRequestsRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/admissions', admissionsRoutes);
app.use('/api/messages', studentMessagesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/schools', schoolRoutes);
app.use('/api', academicRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/staff-access', staffAccessRoutes);
app.use('/api', resourceRoutes);

app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use(errorHandler);

export default app;
