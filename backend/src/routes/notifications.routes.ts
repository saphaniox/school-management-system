import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { pushKey, subscribePush, subscribeVisitorPush, unsubscribePush, unsubscribeVisitorPush } from '../controllers/notifications.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';

const routes = Router();
const visitorPushLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false });
routes.get('/push/key', pushKey);
routes.post('/visitor-push/subscription', visitorPushLimiter, requireTrustedOrigin, subscribeVisitorPush);
routes.delete('/visitor-push/subscription', visitorPushLimiter, requireTrustedOrigin, unsubscribeVisitorPush);
routes.use(authenticate, requirePasswordChanged);
routes.post('/push/subscription', requireTrustedOrigin, subscribePush);
routes.delete('/push/subscription', requireTrustedOrigin, unsubscribePush);

export default routes;
