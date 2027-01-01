import { useCallback, useEffect, useState } from 'react';
import { Mail, Send } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { ErrorNote, Field, Modal, PageHeader, Spinner } from '../../components/ui';

type Campaign = { id: string; subject: string; attempted_count: number; sent_count: number; failed_count: number; created_at: string };

export default function PlatformNewsletter() {
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.platform.newsletter();
      setSubscriberCount(data.active_subscribers);
      setCampaigns(data.campaigns);
    } catch (cause) {
      setError(errorMessage(cause, 'Newsletter information could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = async () => {
    setSending(true);
    setError('');
    setResult('');
    try {
      const outcome = await api.platform.sendNewsletter({ subject: subject.trim(), body: body.trim() });
      setResult(`Newsletter sent to ${outcome.sent} of ${outcome.attempted} confirmed subscribers. ${outcome.failed} deliveries failed.`);
      setConfirmOpen(false);
      setSubject('');
      setBody('');
      await load();
    } catch (cause) {
      setError(errorMessage(cause, 'Newsletter could not be sent.'));
    } finally {
      setSending(false);
    }
  };

  return <div className="space-y-6">
    <PageHeader title="Saptech newsletter" subtitle="Manage opt-in subscribers and send product updates through the configured email provider." />
    {error && <ErrorNote message={error} />}
    {result && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{result}</p>}
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-3"><Mail className="mt-0.5 h-5 w-5 shrink-0 text-primary-700 dark:text-primary-300" /><div><h2 className="font-semibold text-slate-900 dark:text-white">Confirmed subscribers</h2><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{loading ? 'Loading subscriber count…' : `${subscriberCount.toLocaleString()} people have confirmed newsletter emails.`} Subscribers can unsubscribe from every issue.</p></div></div>
      <div className="mt-6 grid gap-4">
        <Field label="Subject"><input className="input" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={120} placeholder="A clear subject for your update" /><span className="mt-1 block text-right text-xs text-slate-400">{subject.length}/120</span></Field>
        <Field label="Newsletter message"><textarea className="input min-h-40 resize-y" value={body} onChange={(event) => setBody(event.target.value)} maxLength={5000} placeholder="Write a useful product update or school management note. Separate paragraphs with a blank line." /><span className="mt-1 block text-right text-xs text-slate-400">{body.length}/5000</span></Field>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Email delivery must be enabled in Email delivery settings. The current service sends to up to 1,000 confirmed subscribers per issue.</p>
        <button type="button" className="btn-primary inline-flex w-fit items-center gap-2" disabled={loading || subscriberCount === 0 || subject.trim().length < 3 || body.trim().length < 10} onClick={() => { setError(''); setConfirmOpen(true); }}><Send className="h-4 w-4" />Review and send</button>
      </div>
    </section>

    <section className="card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h2 className="font-semibold text-slate-900 dark:text-white">Recent newsletters</h2></div>
      {loading ? <div className="flex justify-center p-8"><Spinner className="h-5 w-5" /></div> : campaigns.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{campaigns.map((campaign) => <article key={campaign.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{campaign.subject}</h3><p className="mt-1 text-xs text-slate-500">{campaign.sent_count} sent · {campaign.failed_count} failed</p></div><div className="text-xs text-slate-500 sm:text-right"><p>{campaign.attempted_count} attempted</p><time dateTime={campaign.created_at}>{new Date(campaign.created_at).toLocaleString()}</time></div></article>)}</div> : <p className="p-5 text-sm text-slate-500 dark:text-slate-400">No newsletter issues have been sent.</p>}
    </section>

    <Modal open={confirmOpen} title="Review newsletter send" onClose={() => { if (!sending) setConfirmOpen(false); }}>
      <div className="space-y-4"><div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950"><p className="font-semibold text-slate-900 dark:text-white">{subject}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{body}</p></div><p className="text-sm leading-6 text-slate-600 dark:text-slate-300">This will email {subscriberCount.toLocaleString()} confirmed subscribers. Each message includes an unsubscribe link. You cannot recall an email after it has been accepted by the provider.</p><div className="flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={sending} onClick={() => setConfirmOpen(false)}>Go back</button><button type="button" className="btn-primary" disabled={sending} onClick={() => void send()}>{sending && <Spinner className="h-4 w-4" />}Send newsletter</button></div></div>
    </Modal>
  </div>;
}
