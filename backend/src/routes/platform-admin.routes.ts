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
} from '../controllers/platform-admin.controller.js';
import {
  authenticatePlatformAdmin,
  requirePlatformAdminPasswordChanged,
  requirePlatformSuperAdmin,
} from '../middleware/authenticate-platform-admin.js';

const routes = Router();
const pushSendLimiter = rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });
const newsletterSendLimiter = rateLimit({ windowMs: 5 * 60_000, limit: 1, standardHeaders: 'draft-8', legacyHeaders: false });
routes.use(authenticatePlatformAdmin, requirePlatformAdminPasswordChanged);

routes.get('/overview', overview);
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
routes.post('/push/send', requirePlatformSuperAdmin, pushSendLimiter, sendPush);
routes.get('/newsletter', requirePlatformSuperAdmin, newsletterOverview);
routes.post('/newsletter/send', requirePlatformSuperAdmin, newsletterSendLimiter, sendNewsletter);
routes.get('/audit', auditLog);

export default routes;
