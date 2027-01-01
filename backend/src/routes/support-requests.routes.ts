import { Router } from 'express';
import { createForSchool, listForSchool, replyForSchool } from '../controllers/support-requests.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';

const routes = Router();
routes.use(authenticate, requirePasswordChanged);
routes.get('/requests', listForSchool);
routes.post('/requests', requireTrustedOrigin, createForSchool);
routes.post('/requests/:id/replies', requireTrustedOrigin, replyForSchool);
export default routes;
