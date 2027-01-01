import { Router } from 'express';
import {
  auditLog,
  emailSettings,
  createAdmin,
  getSchool,
  listAdmins,
  emailDeliveryLog,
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
routes.patch('/email-settings', requirePlatformSuperAdmin, updateEmailSettings);
routes.get('/email-deliveries', requirePlatformSuperAdmin, emailDeliveryLog);
routes.get('/audit', auditLog);

export default routes;
