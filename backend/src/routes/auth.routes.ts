import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { acceptInvitation, changePassword, login, logout, me, register, updateLanguage } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import { languagePreferenceSchema, registerSchema, signInSchema } from '../validators/auth.validators.js';
import { changePasswordSchema } from '../validators/staff-access.validators.js';

const authRoutes = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });
const invitationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });

authRoutes.post('/register', registerLimiter, validateBody(registerSchema), register);
authRoutes.post('/login', loginLimiter, validateBody(signInSchema), login);
authRoutes.post('/accept-invitation', invitationLimiter, acceptInvitation);
authRoutes.post('/change-password', authenticate, validateBody(changePasswordSchema), changePassword);
authRoutes.patch('/preferences', authenticate, validateBody(languagePreferenceSchema), updateLanguage);
authRoutes.get('/me', authenticate, me);
authRoutes.post('/logout', authenticate, logout);

export default authRoutes;
