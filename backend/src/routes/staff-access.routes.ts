import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as controller from '../controllers/staff-access.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';
import { authorize } from '../middleware/authorize.js';
import { academicAdminRoles } from '../utils/roles.js';

const staffAccessRoutes = Router();
const provisionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

staffAccessRoutes.use(authenticate, requirePasswordChanged);
staffAccessRoutes.get('/', authorize(...academicAdminRoles), controller.list);
staffAccessRoutes.post(
  '/:staffId',
  authorize(...academicAdminRoles),
  requireTrustedOrigin,
  provisionLimiter,
  controller.create
);

export default staffAccessRoutes;
