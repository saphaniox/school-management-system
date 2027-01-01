import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorNote } from '../components/ui';
import { useAuth } from '../lib/auth';

export default function AcceptPortalInvitation() {
  const [params] = useSearchParams();
  const schoolCode = params.get('school_code') ?? '';
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { acceptPortalInvitation } = useAuth();
  const navigate = useNavigate();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirmation) { setError('The passwords do not match.'); return; }
    setBusy(true);
    const result = await acceptPortalInvitation(schoolCode, token, password);
    setBusy(false);
    if (result) setError(result);
    else navigate('/portal', { replace: true });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12 dark:bg-slate-950">
      <form onSubmit={(event) => void submit(event)} className="card w-full max-w-md space-y-5 p-7 sm:p-8">
        <Link to="/" className="flex items-center gap-3 text-lg font-bold text-slate-900 dark:text-white"><img src="/saptech-logo.png" alt="" className="h-10 w-10" />Saptech</Link>
        <div><h1 className="text-2xl font-bold text-slate-900 dark:text-white">Set up family portal access</h1><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Create a password to view the school records shared with you. The invitation link expires after 48 hours.</p></div>
        {error && <ErrorNote message={error} />}
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">New password<input className="input mt-1.5" type="password" autoComplete="new-password" placeholder="Create a password (12 characters minimum)" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Confirm password<input className="input mt-1.5" type="password" autoComplete="new-password" placeholder="Enter the new password again" minLength={12} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
        <button className="btn-primary w-full" type="submit" disabled={busy || !schoolCode || !token}>{busy ? 'Creating account…' : 'Create portal account'}</button>
      </form>
    </main>
  );
}
