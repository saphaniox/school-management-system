import { useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, LoaderCircle, Mail } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { ThemeToggle } from '../components/ui';
import BrandMark from '../components/BrandMark';

export default function PasswordRecovery({ mode }: { mode: 'request' | 'reset' }) {
  const [params] = useSearchParams();
  const [schoolCode, setSchoolCode] = useState(params.get('school_code') ?? '');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const token = params.get('token') ?? '';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'request') {
        await api.auth.requestPasswordReset(schoolCode.trim(), email.trim());
        setSent(true);
      } else {
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        await api.auth.resetPassword(schoolCode.trim(), token, password);
        setFinished(true);
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not complete this request. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const unavailableLink = mode === 'reset' && (!token || !schoolCode);
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-5 py-12 dark:bg-slate-950">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 sm:p-9">
        <div className="mb-8 flex items-center justify-between"><Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white p-0.5"><BrandMark className="h-full w-full" /></span> Saptech</Link><ThemeToggle /></div>
        {mode === 'request' ? <Mail className="mb-4 h-7 w-7 text-primary-700 dark:text-primary-300" /> : <KeyRound className="mb-4 h-7 w-7 text-primary-700 dark:text-primary-300" />}
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{mode === 'request' ? 'Reset your password' : 'Choose a new password'}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{mode === 'request' ? 'Enter your school code and account email. We’ll send a one-time reset link if the account is active.' : 'Your reset link can only be used once and expires after 30 minutes.'}</p>

        {sent && <div role="status" className="mt-5 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />If the account exists, a reset link is on its way. Check your inbox.</div>}
        {finished && <div role="status" className="mt-5 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />Your password has been changed. Sign in with your new password.</div>}
        {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
        {unavailableLink && <div role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">This reset link is incomplete. Request a new one from the sign-in page.</div>}

        {!sent && !finished && !unavailableLink && <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-4">
          {mode === 'request' && <>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">School code<input required minLength={10} maxLength={16} autoComplete="organization" value={schoolCode} onChange={(event) => setSchoolCode(event.target.value.toUpperCase())} className="input mt-1.5" /></label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Account email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="input mt-1.5" /></label>
          </>}
          {mode === 'reset' && <>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">New password<input required type="password" minLength={4} maxLength={128} autoComplete="new-password" placeholder="Create a new password (4 characters minimum)" value={password} onChange={(event) => setPassword(event.target.value)} className="input mt-1.5" /><span className="mt-1 block text-xs font-normal text-slate-500">Use at least 4 characters.</span></label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Confirm new password<input required type="password" minLength={4} maxLength={128} autoComplete="new-password" placeholder="Enter the new password again" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="input mt-1.5" /></label>
          </>}
          <button type="submit" disabled={busy} className="btn-primary mt-2 w-full justify-center py-3">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{busy ? 'Please wait…' : mode === 'request' ? 'Send reset link' : 'Change password'}</button>
        </form>}
        <Link to="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300"><ArrowLeft className="h-4 w-4" /> Back to sign in</Link>
        <Link to="/help" className="mt-3 block text-sm font-semibold text-primary-700 hover:underline dark:text-primary-300">Help and user guides</Link>
      </section>
    </main>
  );
}
