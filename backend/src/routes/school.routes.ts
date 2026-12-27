import { Router } from 'express';
import { update } from '../controllers/school.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';

const schoolRoutes = Router();
schoolRoutes.use(authenticate, requirePasswordChanged);
schoolRoutes.patch('/me', requireTrustedOrigin, update);
export default schoolRoutes;
