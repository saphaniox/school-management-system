import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { changePassword, login, logout, me } from '../controllers/platform-admin-auth.controller.js';
import { authenticatePlatformAdmin } from '../middleware/authenticate-platform-admin.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePlatformAdminPasswordSchema,
  platformAdminLoginSchema,
} from '../validators/platform-admin.validators.js';

const routes = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

routes.post('/login', loginLimiter, validateBody(platformAdminLoginSchema), login);
routes.get('/me', authenticatePlatformAdmin, me);
routes.post('/logout', authenticatePlatformAdmin, logout);
routes.post('/change-password', authenticatePlatformAdmin, validateBody(changePlatformAdminPasswordSchema), changePassword);

export default routes;
