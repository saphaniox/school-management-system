import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { EmailProvider, PlatformAdmin, PlatformEmailSettings } from '../../lib/models';
import { ErrorNote, PageHeader, SearchableSelect, Spinner } from '../../components/ui';
import type { ResourcePage } from '../../lib/api';

type DeliveryRow = { provider: string; status: string; created_at: string; updated_at: string };

const providerNames: Record<EmailProvider, string> = {
  disabled: 'Disabled',
  smtp: 'SMTP',
  resend: 'Resend',
  brevo: 'Brevo',
};

export default function PlatformEmailSettingsPage({ admin }: { admin: PlatformAdmin }) {
  const [settings, setSettings] = useState<PlatformEmailSettings | null>(null);
  const [templates, setTemplates] = useState<Array<{ id: string; name: string }>>([]);
  const [primary, setPrimary] = useState<EmailProvider>('disabled');
  const [fallback, setFallback] = useState<Exclude<EmailProvider, 'disabled'> | ''>('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<ResourcePage<DeliveryRow> | null>(null);
  const [deliveryLoading, setDeliveryLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [result, catalog] = await Promise.all([api.platform.emailSettings(), api.platform.emailTemplates()]);
      setSettings(result);
      setTemplates(catalog);
      setPrimary(result.primary_provider);
      setFallback(result.fallback_provider ?? '');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load email delivery settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadDeliveries = useCallback(async () => {
    setDeliveryLoading(true);
    try { setDeliveries(await api.platform.emailDeliveries()); }
    catch (loadError) { setError(errorMessage(loadError, 'Could not load email delivery history.')); }
    finally { setDeliveryLoading(false); }
  }, []);
  useEffect(() => { void loadDeliveries(); }, [loadDeliveries]);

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
            <SearchableSelect id="email-primary" className={selectClass} value={primary} options={[
              { value: 'disabled', label: providerNames.disabled }, { value: 'resend', label: providerNames.resend },
              { value: 'brevo', label: providerNames.brevo }, { value: 'smtp', label: providerNames.smtp },
            ]} onChange={(value) => {
              const next = value as EmailProvider;
              setPrimary(next);
              if (next === 'disabled' || next === fallback) setFallback('');
            }} />
          </div>

          <div>
            <label htmlFor="email-fallback" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Fallback provider</label>
            <SearchableSelect id="email-fallback" className={selectClass} value={fallback} emptyLabel="No fallback" options={(['resend', 'brevo', 'smtp'] as const).filter((provider) => provider !== primary).map((provider) => ({ value: provider, label: providerNames[provider] }))} onChange={(value) => setFallback(value as Exclude<EmailProvider, 'disabled'> | '')} disabled={primary === 'disabled'} />
            <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">The fallback is used when the primary provider reports a send failure. Keep both providers configured in Dokploy.</p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200">Provider configuration</div>
            {(['resend', 'brevo', 'smtp'] as const).map((provider) => {
              const configured = providerStatus(provider);
              return <div key={provider} className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-slate-800">
                <div><p className="text-sm font-medium text-slate-800 dark:text-slate-200">{providerNames[provider]}</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{provider === 'resend' ? 'RESEND_API_KEY' : provider === 'brevo' ? 'BREVO_API_KEY' : 'SMTP_HOST and credentials'}</p></div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${configured ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>{configured ? 'Environment ready' : 'Not set'}</span>
              </div>;
            })}
            <div className="flex items-center justify-between gap-4 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
              <div><p className="text-sm font-medium text-slate-800 dark:text-slate-200">Sender address</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">EMAIL_FROM</p></div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${settings?.sender_configured ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>{settings?.sender_configured ? 'Set' : 'Missing'}</span>
            </div>
          </div>
          <section aria-labelledby="email-auth-heading" className="rounded-xl border border-primary-200 bg-primary-50/60 p-4 dark:border-primary-900 dark:bg-primary-950/30 sm:p-5">
            <h2 id="email-auth-heading" className="text-sm font-semibold text-slate-900 dark:text-white">Before sending production email</h2>
            <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
              <li>Use a sender on a domain you own, such as <span className="font-medium">Saptech &lt;accounts@sapsms.com&gt;</span>, and set a monitored reply address.</li>
              <li>Verify the sending domain separately in every selected provider, including the fallback. Publish the SPF and DKIM records shown by each provider.</li>
              <li>Keep one SPF record per DNS hostname; combine provider mechanisms only as their setup guides direct. Publish DMARC for the sender domain and align the visible From domain with authenticated SPF or DKIM.</li>
              <li>Send a test to Gmail and Outlook, then inspect the received message headers for <span className="font-medium">SPF: PASS</span>, <span className="font-medium">DKIM: PASS</span>, and <span className="font-medium">DMARC: PASS</span>.</li>
              <li>Start with expected account emails and increase volume gradually. Send only messages recipients expect.</li>
            </ol>
            <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">“Environment ready” only means the backend has the provider key and sender setting. It does not confirm DNS authentication or inbox placement.</p>
          </section>
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">Provider keys and the verified sender address stay in the backend environment. Set them in Dokploy, then return here to select a primary provider and optional fallback. Only superadmins can change this setting.</p>
          {admin.role === 'super_admin' && <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner />}Save email settings</button></div>}
        </form>
      </section>
      <section className="card mt-5 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div><h2 className="text-base font-semibold text-slate-900 dark:text-white">Recent email activity</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Delivery events use provider message IDs and do not show recipient addresses.</p></div>
          <button type="button" className="btn-secondary" onClick={() => void loadDeliveries()} disabled={deliveryLoading}>Refresh</button>
        </div>
        {deliveryLoading ? <div className="flex justify-center p-8"><Spinner className="h-5 w-5" /></div> : deliveries?.items.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{deliveries.items.map((item, index) => <div key={`${item.provider}-${item.created_at}-${index}`} className="grid gap-1 px-5 py-3 sm:grid-cols-[1fr_auto_auto] sm:items-center"><span className="text-sm font-medium capitalize text-slate-800 dark:text-slate-200">{item.provider}</span><span className="text-sm capitalize text-slate-600 dark:text-slate-300">{item.status}</span><time className="text-xs text-slate-500 dark:text-slate-400" dateTime={item.updated_at}>{new Date(item.updated_at).toLocaleString()}</time></div>)}</div> : <p className="p-5 text-sm text-slate-500 dark:text-slate-400">No delivery records yet. Send a message after migration 005 is applied.</p>}
      </section>
      <section className="card mt-5 p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900 dark:text-white">Email template library</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Branded account, academic, finance, and school update messages.</p></div><span className="rounded-md bg-slate-100 px-2 py-1 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">{templates.length} templates</span></div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{templates.map((template) => <li key={template.id} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-300">{template.name}</li>)}</ul>
      </section>
    </div>
  );
}
