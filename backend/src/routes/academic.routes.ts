import { Router } from 'express';
import { attendance, marks, payment } from '../controllers/academic.controller.js';
import { dashboard } from '../controllers/school.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { authorize } from '../middleware/authorize.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';
import { financeWriterRoles, teacherWriterRoles } from '../utils/roles.js';

const academicRoutes = Router();
academicRoutes.use(authenticate, requirePasswordChanged);
academicRoutes.get('/dashboard', dashboard);
academicRoutes.post('/attendance/batch', authorize(...teacherWriterRoles), requireTrustedOrigin, attendance);
academicRoutes.post('/marks/batch', authorize(...teacherWriterRoles), requireTrustedOrigin, marks);
academicRoutes.post('/payments', authorize(...financeWriterRoles), requireTrustedOrigin, payment);
export default academicRoutes;
