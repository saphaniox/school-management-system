import { useCallback, useEffect, useState } from 'react';
import { BellRing, Send } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { ErrorNote, Field, Modal, PageHeader, SearchableSelect, Spinner } from '../../components/ui';

const audienceNames: Record<string, string> = {
  all: 'All school users',
  school_owners: 'School owners',
  school_admins: 'School administrators',
  teachers: 'Teachers',
  parents: 'Parents and guardians',
  students: 'Students',
};

const pushTemplates = [
  { id: 'custom', label: 'Write a new message', title: '', body: '', audience: 'all', url: '/#/' },
  { id: 'school_announcement', label: 'School announcement', title: 'A new school announcement is available', body: 'Sign in to Saptech to read the latest update from your school.', audience: 'all', url: '/#/announcements' },
  { id: 'term_dates', label: 'Academic dates updated', title: 'Academic dates have been updated', body: 'Please check Saptech for the latest term dates and school calendar information.', audience: 'parents', url: '/#/terms' },
  { id: 'exam_schedule', label: 'Exam schedule reminder', title: 'Exam schedule reminder', body: 'The school exam schedule is available. Sign in to review dates and instructions.', audience: 'students', url: '/#/exams' },
  { id: 'results_ready', label: 'Results available', title: 'Results are available', body: 'New assessment results have been shared with your account. Sign in to review them.', audience: 'parents', url: '/#/' },
  { id: 'fee_statement', label: 'Fee statement reminder', title: 'Please review the fee statement', body: 'A current school fee statement is available in the family portal.', audience: 'parents', url: '/#/' },
  { id: 'planned_maintenance', label: 'Planned service maintenance', title: 'Planned Saptech maintenance', body: 'Saptech maintenance is planned. Please save your work and check back later for service updates.', audience: 'all', url: '/#/' },
  { id: 'security_reminder', label: 'Account security reminder', title: 'Keep your account secure', body: 'Use your own account and do not share your password or sign-in link with anyone.', audience: 'all', url: '/#/support' },
];

type Campaign = {
  id: string; title: string; body: string; target_audience: string; school_code: string | null;
  sent_count: number; failed_count: number; expired_count: number; created_at: string;
};

export default function PlatformPushNotifications() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [title, setTitle] = useState('');
  const [templateId, setTemplateId] = useState('custom');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('/#/');
  const [audience, setAudience] = useState('all');
  const [schoolCode, setSchoolCode] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setCampaigns(await api.platform.pushCampaigns()); }
    catch (cause) { setError(errorMessage(cause, 'Push notification history could not be loaded.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = async () => {
    setSending(true);
    setError(null);
    setResult(null);
    try {
      const outcome = await api.platform.sendPush({
        title: title.trim(), body: body.trim(), url: url.trim(), target_audience: audience,
        ...(schoolCode.trim() ? { school_code: schoolCode.trim().toUpperCase() } : {}),
      });
      setResult(`Push sent to ${outcome.sent} browser${outcome.sent === 1 ? '' : 's'}. ${outcome.failed} failed and ${outcome.expired} expired subscriptions were skipped or removed.`);
      setConfirmOpen(false);
      setTitle('');
      setBody('');
      await load();
    } catch (cause) {
      setError(errorMessage(cause, 'Push notification could not be sent.'));
    } finally {
      setSending(false);
    }
  };

  return <div className="space-y-6">
    <PageHeader title="Web push notifications" subtitle="Write, review, and send a browser notification to opted-in school users." />
    {error && <ErrorNote message={error} />}
    {result && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{result}</p>}
    <section className="card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3"><BellRing className="mt-0.5 h-5 w-5 shrink-0 text-primary-700 dark:text-primary-300" /><div><h2 className="font-semibold text-slate-900 dark:text-white">Compose notification</h2><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">Recipients must have enabled web notifications in Saptech on their browser or device.</p></div></div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(260px,.8fr)]">
        <div className="space-y-4">
          <Field label="Start from a template"><SearchableSelect className="input" value={templateId} options={pushTemplates.map((template) => ({ value: template.id, label: template.label }))} onChange={(value) => {
            const template = pushTemplates.find((item) => item.id === value) ?? pushTemplates[0]!;
            setTemplateId(template.id);
            setTitle(template.title);
            setBody(template.body);
            setAudience(template.audience);
            setUrl(template.url);
          }} /></Field>
          <Field label="Audience"><SearchableSelect className="input" value={audience} options={Object.entries(audienceNames).map(([value, label]) => ({ value, label }))} onChange={setAudience} /></Field>
          <Field label="School code (optional)"><input className="input" value={schoolCode} onChange={(event) => setSchoolCode(event.target.value.toUpperCase())} placeholder="Send to one school only" maxLength={16} /></Field>
          <Field label="Notification title"><input className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} placeholder="For example: Term dates updated" /><span className="mt-1 block text-right text-xs text-slate-400">{title.length}/80</span></Field>
          <Field label="Message"><textarea className="input min-h-24 resize-y" value={body} onChange={(event) => setBody(event.target.value)} maxLength={180} placeholder="Write a concise update for recipients." /><span className="mt-1 block text-right text-xs text-slate-400">{body.length}/180</span></Field>
          <Field label="Open this page when selected"><input className="input" value={url} onChange={(event) => setUrl(event.target.value)} maxLength={300} placeholder="/#/" /><span className="mt-1 block text-xs text-slate-500">Use a path within Saptech, such as /#/ or /#/announcements.</span></Field>
          <button type="button" className="btn-primary inline-flex items-center gap-2" disabled={title.trim().length < 3 || body.trim().length < 4 || !url.startsWith('/')} onClick={() => { setError(null); setConfirmOpen(true); }}><Send className="h-4 w-4" />Review and send</button>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/50">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Preview</p>
          <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{title || 'Notification title'}</p>
            <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300">{body || 'Your message will appear here.'}</p>
            <p className="mt-3 text-xs text-slate-400">Saptech · now</p>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">Audience: {audienceNames[audience]}{schoolCode.trim() ? ` · school ${schoolCode.trim().toUpperCase()}` : ' · all active schools'}</p>
        </div>
      </div>
    </section>

    <section className="card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h2 className="font-semibold text-slate-900 dark:text-white">Recent sends</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">The latest 100 campaigns and browser delivery counts.</p></div>
      {loading ? <div className="flex justify-center p-8"><Spinner className="h-5 w-5" /></div> : campaigns.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{campaigns.map((campaign) => <article key={campaign.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{campaign.title}</h3><p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{campaign.body}</p><p className="mt-1 text-xs text-slate-500">{audienceNames[campaign.target_audience] ?? campaign.target_audience}{campaign.school_code ? ` · ${campaign.school_code}` : ''}</p></div><div className="text-xs text-slate-500 sm:text-right"><p>{campaign.sent_count} sent · {campaign.failed_count} failed · {campaign.expired_count} expired</p><time dateTime={campaign.created_at}>{new Date(campaign.created_at).toLocaleString()}</time></div></article>)}</div> : <p className="p-5 text-sm text-slate-500 dark:text-slate-400">No web push campaigns have been sent.</p>}
    </section>

    <Modal open={confirmOpen} title="Review web push notification" onClose={() => { if (!sending) setConfirmOpen(false); }}>
      <div className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950"><p className="font-semibold text-slate-900 dark:text-white">{title}</p><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{body}</p></div>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">This sends to opted-in {audienceNames[audience].toLowerCase()}{schoolCode.trim() ? ` in school ${schoolCode.trim().toUpperCase()}` : ' across all active schools'}. You can’t recall a notification after the browser receives it.</p>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={sending} onClick={() => setConfirmOpen(false)}>Go back</button><button type="button" className="btn-primary" disabled={sending} onClick={() => void send()}>{sending && <Spinner className="h-4 w-4" />}Send notification</button></div>
      </div>
    </Modal>
  </div>;
}
