import { Router } from 'express';
import * as controller from '../controllers/library.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { authorize } from '../middleware/authorize.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';
import { academicAdminRoles, studentWriterRoles } from '../utils/roles.js';

const routes = Router();
routes.use(authenticate, requirePasswordChanged);
routes.get('/books', authorize(...studentWriterRoles, 'teacher'), controller.books);
routes.get('/loans', authorize(...studentWriterRoles, 'teacher'), controller.loans);
routes.post('/books', authorize(...academicAdminRoles), requireTrustedOrigin, controller.createBook);
routes.patch('/books/:id', authorize(...academicAdminRoles), requireTrustedOrigin, controller.updateBook);
routes.post('/loans', authorize(...academicAdminRoles), requireTrustedOrigin, controller.checkout);
routes.patch('/loans/:id/return', authorize(...academicAdminRoles), requireTrustedOrigin, controller.checkin);
export default routes;
