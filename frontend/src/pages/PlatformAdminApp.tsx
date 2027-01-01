import { useEffect, useRef, useState } from 'react';
import { BellRing, Building2, CircleHelp, ClipboardList, Database, LayoutDashboard, LogOut, Mail, ShieldCheck, LifeBuoy, ServerCog, UserRound, UsersRound, Menu, X } from 'lucide-react';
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
import PlatformBackups from './platform-admin/PlatformBackups';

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
            <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Sapsms</p>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Platform sign in</h1>
          </div>
        </div>
        <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
          Sign in with your Sapsms administrator account. School accounts use the school sign-in page.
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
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
        { to: '/platform/backups', label: 'System backups', icon: Database, end: false },
        { to: '/platform/audit', label: 'Audit log', icon: ClipboardList, end: false },
      ] },
    ] : [{ label: 'Administration', links: [{ to: '/platform/audit', label: 'Audit log', icon: ClipboardList, end: false }] }]),
    { label: 'Account', links: [
      { to: '/platform/account', label: 'My account', icon: UserRound, end: false },
      { to: '/help', label: 'Help and guides', icon: CircleHelp, end: false },
    ] },
  ];

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeMenuRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
      ) ?? []);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      menuButtonRef.current?.focus();
    };
  }, [menuOpen]);

  const brand = <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700"><BrandMark className="h-full w-full" /></div>
    <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900 dark:text-white">Sapsms</p><p className="truncate text-xs text-slate-500 dark:text-slate-400">Platform console</p></div>
  </div>;

  const navigation = <nav aria-label="Platform administration" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4">
    {groups.map((group) => <section key={group.label} className="mb-4">
      <h2 className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{group.label}</h2>
      <div className="space-y-0.5">
        {group.links.map(({ to, label, icon: Icon, end }) => <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) => `flex min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
            isActive ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        ><Icon className="h-5 w-5 shrink-0" /><span className="truncate">{label}</span></NavLink>)}
      </div>
    </section>)}
  </nav>;

  const footer = <div className="border-t border-slate-200 p-3 dark:border-slate-800">
    <div className="mb-2 flex items-center justify-between gap-2 px-1">
      <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{admin.full_name}</p><p className="truncate text-xs capitalize text-slate-500">{admin.role.replace('_', ' ')}</p></div>
      <ThemeToggle />
    </div>
    <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800" onClick={onLogout}><LogOut className="h-5 w-5" />Sign out</button>
  </div>;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 lg:flex">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        {brand}
        {navigation}
        {footer}
      </aside>
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-slate-200 bg-white px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] dark:border-slate-800 dark:bg-slate-900 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5"><div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700"><BrandMark className="h-full w-full" /></div><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900 dark:text-white">Sapsms</p><p className="truncate text-xs text-slate-500 dark:text-slate-400">Platform console</p></div></div>
        <button ref={menuButtonRef} type="button" onClick={() => setMenuOpen((open) => !open)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="platform-mobile-navigation">{menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
      </header>
      {menuOpen && <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Platform administration">
        <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMenuOpen(false)} aria-hidden="true" />
        <aside id="platform-mobile-navigation" ref={drawerRef} className="absolute inset-y-0 left-0 flex w-72 max-w-[calc(100vw-1rem)] flex-col bg-white shadow-xl dark:bg-slate-900">
          {brand}
          <div className="border-b border-slate-200 px-3 py-2 dark:border-slate-800"><button ref={closeMenuRef} type="button" onClick={() => setMenuOpen(false)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X className="h-4 w-4" />Close menu</button></div>
          {navigation}
          {footer}
        </aside>
      </div>}
      <main className="min-w-0 flex-1 px-4 pb-8 pt-[calc(4.5rem+env(safe-area-inset-top))] sm:px-6 lg:ml-60 lg:px-8 lg:pb-10 lg:pt-8">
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
        <Route path="backups" element={admin.role === 'super_admin' ? <PlatformBackups /> : <Navigate to="/platform" replace />} />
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
