import { Router } from 'express';
import { auditHistory, clearAuditHistory, exportSchoolData, exportSchoolDataTables, update } from '../controllers/school.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';

const schoolRoutes = Router();
schoolRoutes.use(authenticate, requirePasswordChanged);
schoolRoutes.patch('/me', requireTrustedOrigin, update);
schoolRoutes.get('/audit', auditHistory);
schoolRoutes.delete('/audit', requireTrustedOrigin, clearAuditHistory);
schoolRoutes.get('/export.zip', exportSchoolDataTables);
schoolRoutes.get('/export', exportSchoolData);
export default schoolRoutes;
