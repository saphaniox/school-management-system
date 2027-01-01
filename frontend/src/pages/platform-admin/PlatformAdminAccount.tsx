import { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import type { PlatformAdmin } from '../../lib/models';
import { ErrorNote, Field, PageHeader, PasswordInput, Spinner } from '../../components/ui';

export default function PlatformAdminAccount({ admin }: { admin: PlatformAdmin }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(false);
    if (newPassword !== confirmPassword) { setError('The new passwords do not match.'); return; }
    setBusy(true);
    try {
      await api.platformAuth.changePassword(currentPassword, newPassword);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setSaved(true);
    } catch (cause) { setError(errorMessage(cause, 'Password could not be changed.')); }
    finally { setBusy(false); }
  };

  return <div className="mx-auto max-w-3xl space-y-5">
    <PageHeader title="My account" subtitle="Review your platform access and update your password." />
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"><ShieldCheck className="h-5 w-5" /></span><div><h2 className="font-semibold text-slate-900 dark:text-white">Account details</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">This account can access the Saptech platform console.</p></div></div>
      <dl className="mt-5 grid gap-4 border-t border-slate-200 pt-4 text-sm dark:border-slate-800 sm:grid-cols-2">
        <div><dt className="text-slate-500 dark:text-slate-400">Name</dt><dd className="mt-1 font-medium text-slate-900 dark:text-white">{admin.full_name}</dd></div>
        <div><dt className="text-slate-500 dark:text-slate-400">Email</dt><dd className="mt-1 break-all font-medium text-slate-900 dark:text-white">{admin.email}</dd></div>
        <div><dt className="text-slate-500 dark:text-slate-400">Access level</dt><dd className="mt-1 font-medium capitalize text-slate-900 dark:text-white">{admin.role.replace(/_/g, ' ')}</dd></div>
        <div><dt className="text-slate-500 dark:text-slate-400">Member since</dt><dd className="mt-1 font-medium text-slate-900 dark:text-white">{new Date(admin.created_at).toLocaleDateString()}</dd></div>
      </dl>
    </section>
    <section className="card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3"><KeyRound className="mt-0.5 h-5 w-5 text-primary-700 dark:text-primary-300" /><div><h2 className="font-semibold text-slate-900 dark:text-white">Change password</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Use a password you do not use for another account.</p></div></div>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {saved && <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" role="status">Password changed.</p>}
      <form className="space-y-4" onSubmit={(event) => void changePassword(event)}>
        <Field label="Current password"><PasswordInput className="input" autoComplete="current-password" placeholder="Enter your current password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></Field>
        <Field label="New password"><PasswordInput className="input" autoComplete="new-password" placeholder="Enter a new password" minLength={4} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></Field>
        <Field label="Confirm new password"><PasswordInput className="input" autoComplete="new-password" placeholder="Enter the new password again" minLength={4} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></Field>
        <button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}Change password</button>
      </form>
    </section>
  </div>;
}
