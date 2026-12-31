import { emailConfig } from '../config/env.js';
import type { PlatformAdminIdentity } from '../models/platform-admin.model.js';
import {
  getPlatformEmailSelection,
  savePlatformEmailSelection,
  type ActiveEmailProvider,
  type EmailProvider,
  type PlatformEmailSelection,
} from '../models/platform-email-settings.model.js';
import { recordPlatformAdminAudit } from '../models/platform-admin.model.js';
import { HttpError } from '../utils/http-error.js';

export async function getPlatformEmailSettings() {
  const saved = await getPlatformEmailSelection();
  const selection = saved ?? {
    primary_provider: emailConfig.defaults.primary,
    fallback_provider: emailConfig.defaults.fallback,
  };
  return {
    ...selection,
    sender_configured: Boolean(emailConfig.from),
    providers: (['smtp', 'resend', 'brevo'] as const).map((provider) => ({
      id: provider,
      configured: emailConfig.configuredProviders[provider],
    })),
  };
}

export async function updatePlatformEmailSettings(
  admin: PlatformAdminIdentity | undefined,
  selection: PlatformEmailSelection
) {
  if (!admin) throw new HttpError(401, 'Platform admin authentication required.');
  if (admin.role !== 'super_admin') throw new HttpError(403, 'Super-admin permission is required.');
  const checkProvider = (provider: EmailProvider | null) => {
    if (provider && provider !== 'disabled' && !emailConfig.configuredProviders[provider as ActiveEmailProvider]) {
      throw new HttpError(400, `${provider === 'resend' ? 'Resend' : provider === 'brevo' ? 'Brevo' : 'SMTP'} is not configured. Set its backend environment variables in Dokploy first.`);
    }
  };
  checkProvider(selection.primary_provider);
  checkProvider(selection.fallback_provider);
  if (selection.fallback_provider === selection.primary_provider) {
    throw new HttpError(400, 'Choose a different fallback provider.');
  }
  if (selection.primary_provider === 'disabled' && selection.fallback_provider) {
    throw new HttpError(400, 'Choose a primary provider before setting a fallback.');
  }
  await savePlatformEmailSelection(selection, admin.id);
  await recordPlatformAdminAudit({
    adminId: admin.id,
    actorEmail: admin.email,
    action: 'update_email_delivery',
    targetType: 'email_settings',
    targetId: 'primary',
    details: { primary_provider: selection.primary_provider, fallback_provider: selection.fallback_provider },
  });
  return getPlatformEmailSettings();
}
