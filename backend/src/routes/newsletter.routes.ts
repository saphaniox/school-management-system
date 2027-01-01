import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { confirm, subscribe, unsubscribe } from '../controllers/newsletter.controller.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';
import { validateBody } from '../middleware/validate.js';
import { newsletterSubscribeSchema, newsletterTokenSchema } from '../validators/newsletter.validators.js';

const routes = Router();
const signupLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });
const tokenLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
routes.post('/subscribe', signupLimiter, requireTrustedOrigin, validateBody(newsletterSubscribeSchema), subscribe);
routes.post('/confirm', tokenLimiter, requireTrustedOrigin, validateBody(newsletterTokenSchema), confirm);
routes.post('/unsubscribe', tokenLimiter, requireTrustedOrigin, validateBody(newsletterTokenSchema), unsubscribe);

export default routes;
