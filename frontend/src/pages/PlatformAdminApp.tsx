import { useEffect, useState } from 'react';
import { BellRing, Building2, CircleHelp, ClipboardList, LayoutDashboard, LogOut, Mail, ShieldCheck, LifeBuoy, ServerCog, UserRound, UsersRound } from 'lucide-react';
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../lib/api';
import type { PlatformAdmin } from '../lib/models';
import { ErrorNote, PasswordInput, Spinner, ThemeToggle } from '../components/ui';
import BrandMark from '../components/BrandMark';
import PlatformAdminAudit from './platform-admin/PlatformAdminAudit';
import PlatformAdminOverview from './platform-admin/PlatformAdminOverview';
import PlatformAdminSchools from './platform-admin/PlatformAdminSchools';
import PlatformAdmins from './platform-admin/PlatformAdmins';
import PlatformEmailSettings from './platform-admin/PlatformEmailSettings';
import PlatformPushNotifications from './platform-admin/PlatformPushNotifications';
import PlatformNewsletter from './platform-admin/PlatformNewsletter';
import PlatformSupportRequests from './platform-admin/PlatformSupportRequests';
import PlatformSystemHealth from './platform-admin/PlatformSystemHealth';
import PlatformAdminAccount from './platform-admin/PlatformAdminAccount';

function PlatformAdminLogin({ onLogin }: { onLogin: (admin: PlatformAdmin) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onLogin(await api.platformAuth.login(email, password));
    } catch (loginError) {
      setError(errorMessage(loginError, 'Could not sign in.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10 dark:bg-slate-950">
      <div className="absolute right-5 top-5"><ThemeToggle /></div>
      <section className="card w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white p-0.5"><BrandMark className="h-full w-full" /></div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Saptech</p>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Platform sign in</h1>
          </div>
        </div>
        <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
          Sign in with your Saptech administrator account. School accounts use the school sign-in page.
        </p>
        {error && <div className="mb-4"><ErrorNote message={error} /></div>}
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Email address
            <input
              className="input mt-1.5"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Password
            <PasswordInput
              className="input mt-1.5"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy && <Spinner />}
            Sign in
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-slate-400">
          Platform administrator access is separate from school sign-in.
        </p>
        <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400"><NavLink to="/help" className="font-medium text-primary-700 hover:underline dark:text-primary-300">Help and user guides</NavLink></p>
      </section>
    </main>
  );
}

function ChangePlatformAdminPassword({
  onChanged,
  onLogout,
}: {
  onChanged: (admin: PlatformAdmin) => void;
  onLogout: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api.platformAuth.changePassword(currentPassword, newPassword);
      onChanged(await api.platformAuth.me());
    } catch (changeError) {
      setError(errorMessage(changeError, 'Could not change password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10 dark:bg-slate-950">
      <div className="absolute right-5 top-5"><ThemeToggle /></div>
      <section className="card w-full max-w-md p-8">
        <div className="mb-5 flex items-center gap-3">
          <ShieldCheck className="h-7 w-7 text-primary-600" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Set a new password</h1>
        </div>
        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
          For account security, change the temporary password before opening the admin console.
        </p>
        {error && <div className="mb-4"><ErrorNote message={error} /></div>}
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Current password
            <PasswordInput className="input mt-1.5" autoComplete="current-password" placeholder="Enter your current password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
          </label>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            New password (at least 4 characters)
            <PasswordInput className="input mt-1.5" autoComplete="new-password" placeholder="Create a new password (4 characters minimum)" minLength={4} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
          </label>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Confirm new password
            <PasswordInput className="input mt-1.5" autoComplete="new-password" placeholder="Enter the new password again" minLength={4} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
          </label>
          <div className="flex gap-3">
            <button type="submit" className="btn-primary flex-1" disabled={busy}>
              {busy && <Spinner />} Update password
            </button>
            <button type="button" className="btn-secondary" onClick={onLogout}>Sign out</button>
          </div>
        </form>
      </section>
    </main>
  );
}

function PlatformLayout({
  admin,
  onLogout,
}: {
  admin: PlatformAdmin;
  onLogout: () => void;
}) {
  const groups = [
    { label: 'Workspace', links: [{ to: '/platform', label: 'Overview', icon: LayoutDashboard, end: true }] },
    { label: 'Schools', links: [
      { to: '/platform/schools', label: 'School accounts', icon: Building2, end: false },
      { to: '/platform/support', label: 'Support requests', icon: LifeBuoy, end: false },
    ] },
    ...(admin.role === 'super_admin' ? [
      { label: 'Services', links: [
        { to: '/platform/health', label: 'System health', icon: ServerCog, end: false },
        { to: '/platform/email', label: 'Email delivery', icon: Mail, end: false },
        { to: '/platform/push', label: 'Web push', icon: BellRing, end: false },
        { to: '/platform/newsletter', label: 'Newsletter', icon: Mail, end: false },
      ] },
      { label: 'Administration', links: [
        { to: '/platform/admins', label: 'Admin accounts', icon: UsersRound, end: false },
        { to: '/platform/audit', label: 'Audit log', icon: ClipboardList, end: false },
      ] },
    ] : [{ label: 'Administration', links: [{ to: '/platform/audit', label: 'Audit log', icon: ClipboardList, end: false }] }]),
    { label: 'Account', links: [
      { to: '/platform/account', label: 'My account', icon: UserRound, end: false },
      { to: '/help', label: 'Help and guides', icon: CircleHelp, end: false },
    ] },
  ];

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 lg:flex">
      <aside className="flex w-full flex-col border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:fixed lg:inset-y-0 lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-5 dark:border-slate-800">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white p-0.5"><BrandMark className="h-full w-full" /></div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Saptech</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Platform console</p>
          </div>
        </div>
        <nav aria-label="Platform administration" className="grid max-w-full grid-cols-2 gap-x-1 gap-y-3 p-3 sm:grid-cols-3 lg:min-h-0 lg:flex lg:flex-1 lg:flex-col lg:gap-2 lg:overflow-y-auto">
          {groups.map((group) => <section key={group.label} className="contents lg:block">
            <h2 className="col-span-full px-3 pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 lg:mt-2">{group.label}</h2>
            <div className="contents lg:block lg:space-y-0.5">
              {group.links.map(({ to, label, icon: Icon, end }) => <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-2.5 text-left text-sm font-medium sm:gap-3 sm:px-3 ${
                  isActive
                    ? 'bg-primary-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" /> <span className="truncate">{label}</span>
              </NavLink>)}
            </div>
          </section>)}
        </nav>
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{admin.full_name}</p>
            <p className="truncate text-xs text-slate-500">{admin.role.replace('_', ' ')}</p>
          </div>
          <div className="flex items-center gap-1"><ThemeToggle /><button type="button" className="btn-secondary px-3 py-2" onClick={onLogout} aria-label="Sign out"><LogOut className="h-4 w-4" /></button></div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:ml-64 lg:p-8">
        <div className="mx-auto w-full max-w-screen-2xl"><Outlet /></div>
      </main>
    </div>
  );
}

export default function PlatformAdminApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<PlatformAdmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.platformAuth.me()
      .then((current) => {
        if (active) setAdmin(current);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (!(error instanceof ApiError && error.status === 401)) {
          setSessionError(errorMessage(error, 'Could not verify platform admin session.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signOut = async () => {
    try {
      await api.platformAuth.logout();
      setAdmin(null);
      navigate('/platform/login', { replace: true });
    } catch (error) {
      setSessionError(errorMessage(error, 'Could not sign out.'));
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner className="h-10 w-10 text-primary-600" /></div>;
  }
  if (!admin && location.pathname !== '/platform/login') {
    return <Navigate to="/platform/login" replace />;
  }
  if (!admin) {
    return (
      <>
        {sessionError && <div className="fixed inset-x-4 top-4 z-10 mx-auto max-w-md"><ErrorNote message={sessionError} /></div>}
        <PlatformAdminLogin onLogin={(signedInAdmin) => {
          setSessionError(null);
          setAdmin(signedInAdmin);
          navigate('/platform', { replace: true });
        }} />
      </>
    );
  }
  if (admin.must_change_password) {
    return <ChangePlatformAdminPassword onChanged={setAdmin} onLogout={() => void signOut()} />;
  }

  return (
    <Routes>
      <Route path="/platform" element={<PlatformLayout admin={admin} onLogout={() => void signOut()} />}>
        <Route index element={<PlatformAdminOverview admin={admin} />} />
        <Route path="health" element={admin.role === 'super_admin' ? <PlatformSystemHealth /> : <Navigate to="/platform" replace />} />
        <Route path="account" element={<PlatformAdminAccount admin={admin} />} />
        <Route path="schools" element={<PlatformAdminSchools admin={admin} />} />
        <Route path="admins" element={admin.role === 'super_admin' ? <PlatformAdmins admin={admin} /> : <Navigate to="/platform" replace />} />
        <Route path="email" element={admin.role === 'super_admin' ? <PlatformEmailSettings admin={admin} /> : <Navigate to="/platform" replace />} />
        <Route path="push" element={admin.role === 'super_admin' ? <PlatformPushNotifications /> : <Navigate to="/platform" replace />} />
        <Route path="newsletter" element={admin.role === 'super_admin' ? <PlatformNewsletter /> : <Navigate to="/platform" replace />} />
        <Route path="support" element={<PlatformSupportRequests />} />
        <Route path="audit" element={<PlatformAdminAudit />} />
        <Route path="*" element={<Navigate to="/platform" replace />} />
      </Route>
    </Routes>
  );
}
