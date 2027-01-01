import type { RequestHandler } from 'express';
import { cookieOptions } from '../middleware/authenticate.js';
import { env } from '../config/env.js';
import {
  acceptStaffInvitation,
  completeSchoolPasswordReset,
  changeOwnPassword,
  getSessionContext,
  registerSchool,
  requestSchoolPasswordReset,
  signIn,
  signOut,
  updateLanguagePreference,
  updateProfilePhoto,
} from '../services/auth.service.js';
import { acceptStaffInvitationSchema, changePasswordSchema } from '../validators/staff-access.validators.js';
import { HttpError } from '../utils/http-error.js';
import { completePasswordResetSchema, languagePreferenceSchema, profilePhotoSchema, requestPasswordResetSchema } from '../validators/auth.validators.js';

export const updateLanguage: RequestHandler = async (req, res) => {
  if (!req.user || !req.sessionTokenHash) throw new HttpError(401, 'Authentication required.');
  const body = languagePreferenceSchema.parse(req.body);
  res.json(await updateLanguagePreference(req.user.id, req.sessionTokenHash, body.preferred_language));
};

export const updatePhoto: RequestHandler = async (req, res) => {
  if (!req.user || !req.sessionTokenHash) throw new HttpError(401, 'Authentication required.');
  const body = profilePhotoSchema.parse(req.body);
  res.json(await updateProfilePhoto(req.user.id, req.sessionTokenHash, body.photo_url));
};

export const register: RequestHandler = async (req, res) => {
  const result = await registerSchool(req.body);
  res.cookie(env.SESSION_COOKIE_NAME, result.token, cookieOptions());
  res.status(201).json(result.context);
};

export const login: RequestHandler = async (req, res) => {
  const result = await signIn(req.body.school_code, req.body.email, req.body.password, {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(req.get('user-agent') ? { device: req.get('user-agent')! } : {}),
  });
  res.cookie(env.SESSION_COOKIE_NAME, result.token, cookieOptions());
  res.json(result.context);
};

export const requestPasswordReset: RequestHandler = async (req, res) => {
  const body = requestPasswordResetSchema.parse(req.body);
  await requestSchoolPasswordReset(body.school_code, body.email);
  res.status(202).json({ message: 'If the account exists, a password reset link will be sent to its email address.' });
};

export const completePasswordReset: RequestHandler = async (req, res) => {
  const body = completePasswordResetSchema.parse(req.body);
  await completeSchoolPasswordReset(body.school_code, body.token, body.password);
  res.status(204).end();
};

export const me: RequestHandler = async (req, res) => {
  if (!req.sessionTokenHash) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const context = await getSessionContext(req.sessionTokenHash);
  if (!context) {
    res.clearCookie(env.SESSION_COOKIE_NAME, cookieOptions());
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  res.json(context);
};

export const logout: RequestHandler = async (req, res) => {
  if (req.sessionTokenHash) await signOut(req.sessionTokenHash);
  res.clearCookie(env.SESSION_COOKIE_NAME, cookieOptions());
  res.status(204).end();
};

export const acceptInvitation: RequestHandler = async (req, res) => {
  const body = acceptStaffInvitationSchema.parse(req.body);
  const result = await acceptStaffInvitation(body.school_code, body.token, body.password);
  res.cookie(env.SESSION_COOKIE_NAME, result.token, cookieOptions());
  res.status(201).json(result.context);
};

export const changePassword: RequestHandler = async (req, res) => {
  if (!req.user || !req.sessionTokenHash) throw new HttpError(401, 'Authentication required.');
  const body = changePasswordSchema.parse(req.body);
  const context = await changeOwnPassword(
    req.user.id,
    req.sessionTokenHash,
    body.current_password,
    body.new_password
  );
  res.json(context);
};
