import { Router } from 'express';
import { download, receiveUpload, remove, upload } from '../controllers/files.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';
import { authorize } from '../middleware/authorize.js';

const fileRoutes = Router();
fileRoutes.use(authenticate, requirePasswordChanged);
fileRoutes.post(
  '/',
  authorize('school_owner', 'school_admin', 'headteacher', 'bursar', 'teacher', 'parent', 'student'),
  requireTrustedOrigin,
  receiveUpload,
  upload
);
fileRoutes.get('/:id', download);
fileRoutes.delete('/:id', requireTrustedOrigin, remove);
export default fileRoutes;
