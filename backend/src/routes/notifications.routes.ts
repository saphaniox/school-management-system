import { Router } from 'express';
import { pushKey, subscribePush, unsubscribePush } from '../controllers/notifications.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';

const routes = Router();
routes.use(authenticate, requirePasswordChanged);
routes.get('/push/key', pushKey);
routes.post('/push/subscription', requireTrustedOrigin, subscribePush);
routes.delete('/push/subscription', requireTrustedOrigin, unsubscribePush);

export default routes;
