import { useState } from 'react';
import { CheckCircle2, Mail, XCircle } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import { ThemeToggle } from '../components/ui';
import { api, errorMessage } from '../lib/api';

export default function NewsletterAction() {
  const [params] = useSearchParams();
  const location = useLocation();
  const isUnsubscribe = location.pathname.endsWith('/unsubscribe');
  const token = params.get('token') ?? '';
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (isUnsubscribe) await api.newsletter.unsubscribe(token);
      else await api.newsletter.confirm(token);
      setDone(true);
    } catch (cause) {
      setError(errorMessage(cause, 'This request could not be completed. The link may have expired.'));
    } finally {
      setBusy(false);
    }
  };

  return <main className="flex min-h-screen items-center justify-center bg-slate-100 px-5 py-12 dark:bg-slate-950">
    <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-slate-900 sm:p-9">
      <div className="mb-8 flex items-center justify-between"><Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white p-0.5"><BrandMark className="h-full w-full" /></span>Saptech</Link><ThemeToggle /></div>
      {done ? <CheckCircle2 className="mb-4 h-7 w-7 text-emerald-600" /> : isUnsubscribe ? <XCircle className="mb-4 h-7 w-7 text-slate-500" /> : <Mail className="mb-4 h-7 w-7 text-primary-700 dark:text-primary-300" />}
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{done ? isUnsubscribe ? 'You are unsubscribed' : 'Subscription confirmed' : isUnsubscribe ? 'Unsubscribe from Saptech updates' : 'Confirm your newsletter subscription'}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{done ? isUnsubscribe ? 'You will not receive further Saptech newsletter emails at this address.' : 'You will receive occasional Saptech product news and practical school management updates.' : isUnsubscribe ? 'Confirm below to stop receiving Saptech newsletter emails.' : 'Confirm that you want to receive occasional Saptech product news and practical school management updates.'}</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      {!done && token && <button type="button" className="btn-primary mt-6 w-full justify-center" disabled={busy} onClick={() => void submit()}>{busy ? 'Please wait…' : isUnsubscribe ? 'Confirm unsubscribe' : 'Confirm subscription'}</button>}
      {!token && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">This link is incomplete. Please open the full link from your email.</p>}
      <Link to="/" className="mt-6 inline-block text-sm font-semibold text-primary-800 hover:underline dark:text-primary-300">Return to Saptech</Link>
    </section>
  </main>;
}
