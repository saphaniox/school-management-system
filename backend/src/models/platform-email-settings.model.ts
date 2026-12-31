import { registryPool } from '../database/registry-pool.js';

export type EmailProvider = 'disabled' | 'smtp' | 'resend' | 'brevo';
export type ActiveEmailProvider = Exclude<EmailProvider, 'disabled'>;
export type PlatformEmailSelection = { primary_provider: EmailProvider; fallback_provider: ActiveEmailProvider | null };

export async function getPlatformEmailSelection(): Promise<PlatformEmailSelection | null> {
  const result = await registryPool.query<PlatformEmailSelection>(
    'SELECT primary_provider, fallback_provider FROM platform_email_settings WHERE id = 1'
  );
  return result.rows[0] ?? null;
}

export async function savePlatformEmailSelection(
  selection: PlatformEmailSelection,
  adminId: string
) {
  await registryPool.query(
    `INSERT INTO platform_email_settings (id, primary_provider, fallback_provider, updated_by, updated_at)
     VALUES (1, $1, $2, $3, now())
     ON CONFLICT (id) DO UPDATE SET
       primary_provider = EXCLUDED.primary_provider,
       fallback_provider = EXCLUDED.fallback_provider,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()`,
    [selection.primary_provider, selection.fallback_provider, adminId]
  );
}
