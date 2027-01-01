import { Router } from 'express';
import { listLifecycle } from '../controllers/student-lifecycle.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { authorize } from '../middleware/authorize.js';
import { studentWriterRoles } from '../utils/roles.js';

const routes = Router();
routes.use(authenticate, requirePasswordChanged, authorize(...studentWriterRoles, 'teacher'));
routes.get('/:id/lifecycle', listLifecycle);
export default routes;
