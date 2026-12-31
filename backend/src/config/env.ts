import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGIN: z.string().url().default('http://localhost:5173'),
  REGISTRY_DATABASE_URL: z.string().min(1),
  REGISTRY_MIGRATIONS_DATABASE_URL: z.string().min(1).optional(),
  TENANT_DATABASE_URL: z.string().min(1),
  TENANT_DATABASE_PROVISIONER_URL: z.string().min(1),
  TENANT_RUNTIME_SECRET: z.string().min(32),
  DATABASE_SSL: z.enum(['true', 'false']).default('false'),
  SESSION_COOKIE_NAME: z.string().regex(/^[A-Za-z0-9_-]+$/).default('school_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  STORAGE_DIR: z.string().min(1).default('./private-uploads'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(20).default(8),
  EMAIL_PROVIDER: z.enum(['disabled', 'smtp', 'resend', 'brevo']).default(process.env.SMTP_HOST ? 'smtp' : 'disabled'),
  EMAIL_FALLBACK_PROVIDER: z.enum(['disabled', 'smtp', 'resend', 'brevo']).default('disabled'),
  EMAIL_FROM: z.preprocess((value) => value === '' ? undefined : value, z.string().min(3).optional()),
  EMAIL_REPLY_TO: z.preprocess((value) => value === '' ? undefined : value, z.string().email().optional()),
  RESEND_API_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  BREVO_API_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  SMTP_HOST: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  SMTP_PASSWORD: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  SMTP_FROM: z.preprocess((value) => value === '' ? undefined : value, z.string().email().optional()),
});

export const env = envSchema.parse(process.env);
if (new URL(env.APP_ORIGIN).origin !== env.APP_ORIGIN) {
  throw new Error('APP_ORIGIN must be an origin without a path.');
}
const emailFrom = env.EMAIL_FROM ?? env.SMTP_FROM;
if (env.SMTP_HOST && Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
  throw new Error('SMTP_USER and SMTP_PASSWORD must either both be set or both be empty.');
}

export const emailConfig = {
  from: emailFrom,
  defaults: { primary: env.EMAIL_PROVIDER, fallback: env.EMAIL_FALLBACK_PROVIDER === 'disabled' ? null : env.EMAIL_FALLBACK_PROVIDER },
  configuredProviders: {
    smtp: Boolean(env.SMTP_HOST && emailFrom),
    resend: Boolean(env.RESEND_API_KEY && emailFrom),
    brevo: Boolean(env.BREVO_API_KEY && emailFrom),
  },
};
