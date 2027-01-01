import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().url(),
  TENANT_RUNTIME_SECRET: z.string().min(32),
  DATABASE_SSL: z.enum(['true', 'false']).default('false'),
  SESSION_COOKIE_NAME: z.string().regex(/^[A-Za-z0-9_-]+$/).default('school_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(60).default(60),
  PLATFORM_ADMIN_SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(60).default(2),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  STORAGE_DIR: z.string().min(1).default('./private-uploads'),
  BACKUP_STATUS_DIR: z.string().min(1).default('./backup-status'),
  RESTORE_JOBS_DIR: z.string().min(1).default('./restore-jobs'),
  BACKUP_RESTORE_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  MAX_BACKUP_UPLOAD_GB: z.coerce.number().int().min(1).max(100).default(20),
  BACKUP_S3_URI: z.string().optional().default(''),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(20).default(8),
  CLAMAV_HOST: z.string().trim().default(''),
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
  CLAMAV_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  EMAIL_PROVIDER: z.enum(['auto', 'disabled', 'smtp', 'resend', 'brevo']).default('auto'),
  EMAIL_FALLBACK_PROVIDER: z.enum(['disabled', 'smtp', 'resend', 'brevo']).default('disabled'),
  EMAIL_FROM: z.preprocess((value) => value === '' ? undefined : value, z.string().min(3).optional()),
  EMAIL_REPLY_TO: z.preprocess((value) => value === '' ? undefined : value, z.string().email().default('support@saptechug.com')),
  RESEND_API_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  BREVO_API_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  RESEND_WEBHOOK_SECRET: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  BREVO_WEBHOOK_SECRET: z.preprocess((value) => value === '' ? undefined : value, z.string().min(32).optional()),
  WEB_PUSH_VAPID_PUBLIC_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().min(80).optional()),
  WEB_PUSH_VAPID_PRIVATE_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().min(40).optional()),
  WEB_PUSH_SUBJECT: z.string().url().default('mailto:no-reply@saptechug.com'),
  SMTP_HOST: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  SMTP_PASSWORD: z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional()),
  SMTP_FROM: z.preprocess((value) => value === '' ? undefined : value, z.string().email().optional()),
});

export const env = envSchema.parse(process.env);
if (new URL(env.CLIENT_URL).origin !== env.CLIENT_URL) {
  throw new Error('CLIENT_URL must be an origin without a path.');
}
const emailFrom = env.EMAIL_FROM ?? env.SMTP_FROM;
if (env.SMTP_HOST && Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
  throw new Error('SMTP_USER and SMTP_PASSWORD must either both be set or both be empty.');
}

const configuredProviders = {
  smtp: Boolean(env.SMTP_HOST && emailFrom),
  resend: Boolean(env.RESEND_API_KEY && emailFrom),
  brevo: Boolean(env.BREVO_API_KEY && emailFrom),
};
const automaticProviderOrder = (['brevo', 'resend', 'smtp'] as const)
  .filter((provider) => configuredProviders[provider]);
type SelectedEmailProvider = Exclude<z.infer<typeof envSchema>['EMAIL_PROVIDER'], 'auto'>;
const automaticPrimary: SelectedEmailProvider = automaticProviderOrder[0] ?? 'disabled';
const automaticFallback = automaticProviderOrder[1] ?? null;

export const emailConfig = {
  from: emailFrom,
  defaults: env.EMAIL_PROVIDER === 'auto'
    ? { primary: automaticPrimary, fallback: automaticFallback }
    : {
        primary: env.EMAIL_PROVIDER,
        fallback: env.EMAIL_FALLBACK_PROVIDER === 'disabled' ? null : env.EMAIL_FALLBACK_PROVIDER,
      },
  configuredProviders,
};
