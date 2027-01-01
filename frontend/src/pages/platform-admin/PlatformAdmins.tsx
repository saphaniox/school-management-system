import { useCallback, useEffect, useState } from 'react';
import { Plus, Shield, UserRoundCog, UserX } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import type { PlatformAdmin, PlatformAdminAccount } from '../../lib/models';
import { EmptyState, ErrorNote, Field, Modal, PageHeader, SearchableSelect, Spinner } from '../../components/ui';

const initialForm = {
  full_name: '',
  email: '',
  role: 'support_admin' as PlatformAdmin['role'],
  password: '',
};

function dateTime(value: string | null) {
  return value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
    : 'Never';
}

export default function PlatformAdmins({ admin }: { admin: PlatformAdmin }) {
  const [accounts, setAccounts] = useState<PlatformAdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [pending, setPending] = useState<PlatformAdminAccount | null>(null);
  const [resetTarget, setResetTarget] = useState<PlatformAdminAccount | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [form, setForm] = useState(initialForm);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAccounts(await api.platform.admins());
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load platform admin accounts.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const createAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.platform.createAdmin(form);
      setCreateOpen(false);
      setForm(initialForm);
      setNotice('Admin account created. They must change this temporary password at first sign-in.');
      await loadAccounts();
    } catch (createError) {
      setError(errorMessage(createError, 'Could not create admin account.'));
    } finally {
      setBusy(false);
    }
  };

  const changeAccountStatus = async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.platform.setAdminActive(pending.id, !pending.active);
      setPending(null);
      setNotice(result.changed
        ? `${result.email} account ${result.active ? 'activated' : 'deactivated'}.`
        : `${result.email} account was already ${result.active ? 'active' : 'inactive'}.`);
      await loadAccounts();
    } catch (updateError) {
      setError(errorMessage(updateError, 'Could not update platform admin account.'));
    } finally {
      setBusy(false);
    }
  };

  const resetPasswordForAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!resetTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.platform.resetAdminPassword(resetTarget.id, resetPassword);
      setResetTarget(null);
      setResetPassword('');
      setNotice(`${result.email} must set a new password at their next sign-in. Existing sessions were revoked.`);
      await loadAccounts();
    } catch (resetError) {
      setError(errorMessage(resetError, 'Could not reset admin password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform admin accounts"
        subtitle="Manage privileged platform access. New admins must change their temporary password at first sign-in."
        action={<button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add admin</button>}
      />
      {error && <ErrorNote message={error} />}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</p>}

      <section className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div>
        ) : accounts.length === 0 ? (
          <EmptyState title="No platform admins" hint="Create an additional platform admin account when needed." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="table-head">Administrator</th>
                  <th className="table-head">Access level</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Last sign-in</th>
                  <th className="table-head text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {accounts.map((account) => (
                  <tr key={account.id}>
                    <td className="table-cell">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">{account.full_name}</p>
                      <p className="mt-1 text-xs text-slate-500">{account.email}</p>
                    </td>
                    <td className="table-cell">
                      <span className="inline-flex items-center gap-2 capitalize">
                        <Shield className={`h-4 w-4 ${account.role === 'super_admin' ? 'text-primary-600' : 'text-slate-400'}`} />
                        {account.role.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${account.active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                        {account.active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="table-cell whitespace-nowrap">{dateTime(account.last_login_at)}</td>
                    <td className="table-cell text-right">
                      <div className="flex justify-end gap-2">
                        {account.id !== admin.id && (
                          <button type="button" className="btn-secondary px-3 py-2" onClick={() => { setResetTarget(account); setResetPassword(''); }}>
                            Reset password
                          </button>
                        )}
                        {account.id === admin.id ? (
                          <span className="self-center text-xs text-slate-400">Current account</span>
                        ) : (
                          <button
                            type="button"
                            className={account.active ? 'btn-secondary px-3 py-2 text-red-700 dark:text-red-300' : 'btn-secondary px-3 py-2'}
                            onClick={() => setPending(account)}
                          >
                            <UserX className="h-4 w-4" /> {account.active ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-primary-100 bg-primary-50 p-4 text-sm text-primary-900 dark:border-primary-900/60 dark:bg-primary-950/30 dark:text-primary-100">
        <UserRoundCog className="mt-0.5 h-5 w-5 shrink-0" />
        <p>Support admins can view the school directory and audit log. Only super-admins can suspend schools or manage administrator accounts.</p>
      </div>

      {createOpen && (
        <Modal open title="Create platform admin" onClose={() => !busy && setCreateOpen(false)}>
          <form className="space-y-4" onSubmit={(event) => void createAccount(event)}>
            <Field label="Full name">
              <input className="input" autoComplete="name" maxLength={160} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} required />
            </Field>
            <Field label="Email address">
              <input className="input" type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
            </Field>
            <Field label="Access level">
              <SearchableSelect className="input" value={form.role} options={[
                { value: 'support_admin', label: 'Support admin (read-only)' },
                { value: 'super_admin', label: 'Super-admin (full access)' },
              ]} onChange={(value) => setForm({ ...form, role: value as PlatformAdmin['role'] })} />
            </Field>
            <p className="-mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Super-admins can create other super-admins here. Super-admin access includes platform settings and administrator management.</p>
            <Field label="Temporary password (minimum 4 characters)">
              <input className="input" type="password" autoComplete="new-password" placeholder="Enter a temporary password (4 characters minimum)" minLength={4} maxLength={128} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
            </Field>
            <p className="text-xs text-slate-500">Share the temporary password securely. The new administrator must replace it at first sign-in.</p>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setCreateOpen(false)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner />} Create account</button>
            </div>
          </form>
        </Modal>
      )}

      {pending && (
        <Modal open title={pending.active ? 'Deactivate administrator?' : 'Activate administrator?'} onClose={() => !busy && setPending(null)}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {pending.active
              ? `This immediately revokes active sessions for ${pending.full_name} (${pending.email}).`
              : `This restores platform access for ${pending.full_name} (${pending.email}).`}
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
            <button type="button" className={pending.active ? 'btn-danger' : 'btn-primary'} disabled={busy} onClick={() => void changeAccountStatus()}>
              {busy && <Spinner />}{pending.active ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        </Modal>
      )}
      {resetTarget && (
        <Modal open title="Reset administrator password" onClose={() => !busy && setResetTarget(null)}>
          <form className="space-y-4" onSubmit={(event) => void resetPasswordForAccount(event)}>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Reset credentials for {resetTarget.full_name}. Their active sessions will be revoked and, once active, they must choose a new password at their next sign-in.
            </p>
            <Field label="Temporary password (minimum 4 characters)">
              <input className="input" type="password" autoComplete="new-password" placeholder="Enter a temporary password (4 characters minimum)" minLength={4} maxLength={128} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} required />
            </Field>
            <div className="flex justify-end gap-3">
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setResetTarget(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner />} Reset password</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
