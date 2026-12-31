import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { EmailProvider, PlatformAdmin, PlatformEmailSettings } from '../../lib/models';
import { ErrorNote, PageHeader, Spinner } from '../../components/ui';

const providerNames: Record<EmailProvider, string> = {
  disabled: 'Disabled',
  smtp: 'SMTP',
  resend: 'Resend',
  brevo: 'Brevo',
};

export default function PlatformEmailSettingsPage({ admin }: { admin: PlatformAdmin }) {
  const [settings, setSettings] = useState<PlatformEmailSettings | null>(null);
  const [primary, setPrimary] = useState<EmailProvider>('disabled');
  const [fallback, setFallback] = useState<Exclude<EmailProvider, 'disabled'> | ''>('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.platform.emailSettings();
      setSettings(result);
      setPrimary(result.primary_provider);
      setFallback(result.fallback_provider ?? '');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load email delivery settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.platform.updateEmailSettings(primary, fallback || null);
      setSettings(result);
      setNotice('Email delivery settings saved.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save email delivery settings.'));
    } finally {
      setBusy(false);
    }
  };

  const providerStatus = (provider: Exclude<EmailProvider, 'disabled'>) =>
    settings?.providers.find((item) => item.id === provider)?.configured ?? false;
  const selectClass = 'input';

  if (loading) return <div className="flex justify-center py-16"><Spinner className="h-8 w-8 text-primary-600" /></div>;

  return (
    <div className="max-w-3xl">
      <PageHeader title="Email delivery" subtitle="Choose the provider Saptech uses for account emails." />
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{notice}</p>}

      <section className="card p-5 sm:p-6">
        <form className="space-y-5" onSubmit={(event) => void save(event)}>
          <div>
            <label htmlFor="email-primary" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Primary provider</label>
            <select id="email-primary" className={selectClass} value={primary} onChange={(event) => {
              const next = event.target.value as EmailProvider;
              setPrimary(next);
              if (next === 'disabled' || next === fallback) setFallback('');
            }}>
              <option value="disabled">Disabled</option>
              <option value="resend">Resend</option>
              <option value="brevo">Brevo</option>
              <option value="smtp">SMTP</option>
            </select>
          </div>

          <div>
            <label htmlFor="email-fallback" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Fallback provider</label>
            <select id="email-fallback" className={selectClass} value={fallback} onChange={(event) => setFallback(event.target.value as Exclude<EmailProvider, 'disabled'> | '')} disabled={primary === 'disabled'}>
              <option value="">No fallback</option>
              <option value="resend" disabled={primary === 'resend'}>Resend</option>
              <option value="brevo" disabled={primary === 'brevo'}>Brevo</option>
              <option value="smtp" disabled={primary === 'smtp'}>SMTP</option>
            </select>
            <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">The fallback is used when the primary provider reports a send failure. Keep both providers configured in Dokploy.</p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200">Provider configuration</div>
            {(['resend', 'brevo', 'smtp'] as const).map((provider) => {
              const configured = providerStatus(provider);
              return <div key={provider} className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-slate-800">
                <div><p className="text-sm font-medium text-slate-800 dark:text-slate-200">{providerNames[provider]}</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{provider === 'resend' ? 'RESEND_API_KEY' : provider === 'brevo' ? 'BREVO_API_KEY' : 'SMTP_HOST and credentials'}</p></div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${configured ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>{configured ? 'Configured' : 'Not configured'}</span>
              </div>;
            })}
            <div className="flex items-center justify-between gap-4 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
              <div><p className="text-sm font-medium text-slate-800 dark:text-slate-200">Sender address</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">EMAIL_FROM</p></div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${settings?.sender_configured ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>{settings?.sender_configured ? 'Configured' : 'Not configured'}</span>
            </div>
          </div>
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">Provider keys and the verified sender address stay in the backend environment. Set them in Dokploy, then return here to select a primary provider and optional fallback. Only superadmins can change this setting.</p>
          {admin.role === 'super_admin' && <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner />}Save email settings</button></div>}
        </form>
      </section>
    </div>
  );
}
