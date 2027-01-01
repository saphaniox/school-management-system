import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  auditLog,
  emailSettings,
  emailTemplates,
  createAdmin,
  getSchool,
  listAdmins,
  emailDeliveryLog,
  pushCampaigns,
  sendPush,
  newsletterOverview,
  sendNewsletter,
  listSchools,
  overview,
  resetAdminPassword,
  updateAdminStatus,
  updateEmailSettings,
  updateSchoolStatus,
  systemHealth,
  subscribePlatformAdminPush,
  unsubscribePlatformAdminPush,
  uploadScanningSettings,
  updateUploadScanningSettings,
} from '../controllers/platform-admin.controller.js';
import { listForPlatform as listPlatformSupportRequests, updatePlatformStatus as updatePlatformSupportStatus, replyForPlatform as replyToPlatformSupportRequest } from '../controllers/support-requests.controller.js';
import {
  authenticatePlatformAdmin,
  requirePlatformAdminPasswordChanged,
  requirePlatformSuperAdmin,
} from '../middleware/authenticate-platform-admin.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';
import {
  backupInformation,
  downloadLatestPlatformBackup,
  platformRestoreJobStatus,
  queuePlatformRestore,
  requirePlatformRestoreEnabled,
  receivePlatformBackupUpload,
} from '../controllers/platform-backup.controller.js';

const routes = Router();
const pushSendLimiter = rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });
const newsletterSendLimiter = rateLimit({ windowMs: 5 * 60_000, limit: 1, standardHeaders: 'draft-8', legacyHeaders: false });
routes.get('/backups/jobs/:id', platformRestoreJobStatus);
routes.use(authenticatePlatformAdmin, requirePlatformAdminPasswordChanged);

routes.get('/overview', overview);
routes.get('/backups', requirePlatformSuperAdmin, backupInformation);
routes.get('/backups/latest', requirePlatformSuperAdmin, downloadLatestPlatformBackup);
routes.post('/backups/restore', requirePlatformSuperAdmin, requirePlatformRestoreEnabled, receivePlatformBackupUpload, queuePlatformRestore);
routes.get('/system-health', requirePlatformSuperAdmin, systemHealth);
routes.get('/upload-scanning', requirePlatformSuperAdmin, uploadScanningSettings);
routes.patch('/upload-scanning', requirePlatformSuperAdmin, updateUploadScanningSettings);
routes.get('/support-requests', listPlatformSupportRequests);
routes.patch('/support-requests/:id/status', updatePlatformSupportStatus);
routes.post('/support-requests/:id/replies', replyToPlatformSupportRequest);
routes.get('/schools', listSchools);
routes.get('/schools/:id', getSchool);
routes.patch('/schools/:id/status', requirePlatformSuperAdmin, updateSchoolStatus);
routes.get('/admins', requirePlatformSuperAdmin, listAdmins);
routes.post('/admins', requirePlatformSuperAdmin, createAdmin);
routes.patch('/admins/:id/status', requirePlatformSuperAdmin, updateAdminStatus);
routes.patch('/admins/:id/password', requirePlatformSuperAdmin, resetAdminPassword);
routes.get('/email-settings', requirePlatformSuperAdmin, emailSettings);
routes.get('/email-templates', requirePlatformSuperAdmin, emailTemplates);
routes.patch('/email-settings', requirePlatformSuperAdmin, updateEmailSettings);
routes.get('/email-deliveries', requirePlatformSuperAdmin, emailDeliveryLog);
routes.get('/push/campaigns', requirePlatformSuperAdmin, pushCampaigns);
routes.post('/push/subscription', requirePlatformSuperAdmin, requireTrustedOrigin, subscribePlatformAdminPush);
routes.delete('/push/subscription', requirePlatformSuperAdmin, requireTrustedOrigin, unsubscribePlatformAdminPush);
routes.post('/push/send', requirePlatformSuperAdmin, pushSendLimiter, sendPush);
routes.get('/newsletter', requirePlatformSuperAdmin, newsletterOverview);
routes.post('/newsletter/send', requirePlatformSuperAdmin, newsletterSendLimiter, sendNewsletter);
routes.get('/audit', auditLog);

export default routes;
