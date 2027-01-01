import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { acceptInvitation, changePassword, completePasswordReset, login, logout, me, register, requestPasswordReset, updateLanguage, updatePhoto } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import { languagePreferenceSchema, profilePhotoSchema, registerSchema, signInSchema } from '../validators/auth.validators.js';
import { changePasswordSchema } from '../validators/staff-access.validators.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';

const authRoutes = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });
const invitationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const passwordResetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });

authRoutes.post('/register', registerLimiter, validateBody(registerSchema), register);
authRoutes.post('/login', loginLimiter, validateBody(signInSchema), login);
authRoutes.post('/forgot-password', passwordResetLimiter, requestPasswordReset);
authRoutes.post('/reset-password', passwordResetLimiter, completePasswordReset);
authRoutes.post('/accept-invitation', invitationLimiter, acceptInvitation);
authRoutes.post('/change-password', authenticate, validateBody(changePasswordSchema), changePassword);
authRoutes.patch('/preferences', authenticate, validateBody(languagePreferenceSchema), updateLanguage);
authRoutes.patch('/profile', authenticate, requireTrustedOrigin, validateBody(profilePhotoSchema), updatePhoto);
authRoutes.get('/me', authenticate, me);
authRoutes.post('/logout', authenticate, logout);

export default authRoutes;
