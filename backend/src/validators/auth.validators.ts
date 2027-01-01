import { z } from 'zod';
import { isSupportedCountry, isSupportedCurrency, isSupportedTimeZone, supportedLanguages } from '../utils/regional-data.js';

const password = z.string().min(4, 'Password must be at least 4 characters.').max(128);
const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
export const languagePreferenceSchema = z.object({
  preferred_language: z.enum(supportedLanguages),
}).strict();
export const profilePhotoSchema = z.object({
  photo_url: z.string().regex(/^\/api\/files\/[0-9a-fA-F-]{36}$/).nullable(),
}).strict();

export const signInSchema = z.object({
  school_code: z.string().trim().regex(/^(?:[0-9]{5}|[A-HJ-NP-Z2-9]{5}|[A-F0-9]{10}|[A-F0-9]{16})$/i).transform((value) => value.toUpperCase()),
  email,
  password: z.string().min(1).max(128),
});

export const requestPasswordResetSchema = z.object({
  school_code: z.string().trim().regex(/^(?:[0-9]{5}|[A-HJ-NP-Z2-9]{5}|[A-F0-9]{10}|[A-F0-9]{16})$/i).transform((value) => value.toUpperCase()),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
}).strict();

export const completePasswordResetSchema = z.object({
  school_code: z.string().trim().regex(/^(?:[0-9]{5}|[A-HJ-NP-Z2-9]{5}|[A-F0-9]{10}|[A-F0-9]{16})$/i).transform((value) => value.toUpperCase()),
  token: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/),
  password,
}).strict();

export const registerSchema = z.object({
  email,
  password,
  full_name: z.string().trim().min(2).max(120),
  school_name: z.string().trim().min(2).max(160),
  country: z.string().trim().min(2).max(80).refine(isSupportedCountry, 'Choose a supported country.').default('Uganda'),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase())
    .refine(isSupportedCurrency, 'Choose a supported ISO currency code.').default('UGX'),
  timezone: z.string().trim().min(1).max(100).refine(isSupportedTimeZone, 'Choose a valid time zone.').default('Africa/Kampala'),
  preferred_language: z.enum(supportedLanguages).default('en'),
});
