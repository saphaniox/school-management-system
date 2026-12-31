import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { acceptInvitation, inviteAccess, summary } from '../controllers/student-portal.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';
import { authorize } from '../middleware/authorize.js';

const routes = Router();
routes.post('/accept-invitation', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }), acceptInvitation);
routes.use(authenticate, requirePasswordChanged);
routes.get('/me', authorize('parent', 'student'), summary);
routes.post('/access', requireTrustedOrigin, authorize('school_owner', 'school_admin'), inviteAccess);

export default routes;
