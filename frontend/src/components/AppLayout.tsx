import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  School,
  ClipboardCheck,
  FileText,
  Wallet,
  Briefcase,
  CalendarRange,
  Clock3,
  BookOpen,
  GraduationCap,
  UserRoundPlus,
  MessageCircle,
  FileBarChart,
  LifeBuoy,
  Megaphone,
  Settings,
  Database,
  Bell,
  CircleHelp,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { translate } from '../lib/translations';
import { api } from '../lib/api';
import { Spinner } from './ui';
import BrandMark from './BrandMark';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/students', label: 'Students', icon: Users, roles: ['school_owner', 'school_admin', 'headteacher', 'teacher'] },
  { to: '/admissions', label: 'Admissions', icon: UserRoundPlus, roles: ['school_owner', 'school_admin', 'headteacher'] },
  { to: '/student-progression', label: 'Promotion and graduation', icon: GraduationCap, roles: ['school_owner', 'school_admin', 'headteacher'] },
  { to: '/messages', label: 'Family messages', icon: MessageCircle, roles: ['school_owner', 'school_admin', 'headteacher', 'teacher'] },
  { to: '/classes', label: 'Classes & Subjects', icon: School },
  { to: '/attendance', label: 'Attendance', icon: ClipboardCheck, roles: ['school_owner', 'school_admin', 'headteacher', 'teacher'] },
  { to: '/exams', label: 'Exams & Marks', icon: FileText, roles: ['school_owner', 'school_admin', 'headteacher', 'teacher'] },
  { to: '/fees', label: 'Fees', icon: Wallet, roles: ['school_owner', 'school_admin', 'bursar'] },
  { to: '/staff', label: 'Staff', icon: Briefcase, roles: ['school_owner', 'school_admin', 'headteacher'] },
  { to: '/terms', label: 'Academic Terms', icon: CalendarRange },
  { to: '/calendar', label: 'Academic calendar', icon: CalendarRange, roles: ['school_owner', 'school_admin', 'headteacher', 'teacher'] },
  { to: '/timetable', label: 'Class timetable', icon: Clock3, roles: ['school_owner', 'school_admin', 'headteacher'] },
  { to: '/library', label: 'Library', icon: BookOpen, roles: ['school_owner', 'school_admin', 'headteacher', 'bursar', 'teacher'] },
  { to: '/reports', label: 'Reports & exports', icon: FileBarChart, roles: ['school_owner', 'school_admin', 'headteacher', 'bursar', 'teacher'] },
  { to: '/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['school_owner', 'school_admin'] },
  { to: '/school-data', label: 'School data & activity', icon: Database, roles: ['school_owner', 'school_admin'] },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/help', label: 'Help and guides', icon: CircleHelp },
  { to: '/support-requests', label: 'Support requests', icon: LifeBuoy },
];

export default function AppLayout() {
  const location = useLocation();
  const { profile, school, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const language = profile?.preferred_language ?? 'en';
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
  const visibleNavItems = navItems.filter(
    (item) => !item.roles || item.roles.includes(profile?.role ?? '')
  );
  useEffect(() => {
    let active = true;
    const refreshUnread = async () => {
      try { const inbox = await api.notifications.inbox(); if (active) setUnreadCount(inbox.filter((item) => !item.read_at).length); }
      catch { /* The inbox page will show an alert if notification access is unavailable. */ }
    };
    void refreshUnread();
    const interval = window.setInterval(() => void refreshUnread(), 45_000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [menuOpen]);
  const handleSignOut = async () => {
    const error = await signOut();
    setSignOutError(error);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const menuButton = menuButtonRef.current;
    closeMenuRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
        ) ?? []
      );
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
      document.removeEventListener('keydown', handleKeyDown);
      menuButton?.focus();
    };
  }, [menuOpen]);

  const nav = (
    <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4">
      {visibleNavItems.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-primary-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
            }`
          }
        >
          <Icon className="h-5 w-5 shrink-0" />
          {translate(language, label)}
          {to === '/notifications' && unreadCount > 0 && <span className={`ml-auto min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold ${location.pathname === '/notifications' ? 'bg-white/20 text-white' : 'bg-primary-100 text-primary-800 dark:bg-primary-900 dark:text-primary-200'}`}>{unreadCount > 99 ? '99+' : unreadCount}</span>}
        </NavLink>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700">
        {school?.logo_url
          ? <img src={school.logo_url} alt="" className="h-full w-full object-contain" />
          : <BrandMark className="h-full w-full" />}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{school?.name ?? 'School'}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">School management</p>
      </div>
    </div>
  );

  const footer = (
    <div className="border-t border-slate-200 p-3 dark:border-slate-800">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {profile?.full_name || profile?.role || 'User'}
        </span>
        <button
          onClick={toggleTheme}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label={translate(language, 'Toggle dark mode')}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
      {signOutError && <p role="alert" aria-live="assertive" className="mb-2 px-2 text-xs text-red-600">{signOutError}</p>}
      <button
        onClick={() => void handleSignOut()}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <LogOut className="h-5 w-5" />
        {translate(language, 'Sign out')}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="rtl-sidebar fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        {brand}
        {nav}
        {footer}
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-slate-200 bg-white px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] dark:border-slate-800 dark:bg-slate-900 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700">
            {school?.logo_url
              ? <img src={school.logo_url} alt="" className="h-full w-full object-contain" />
              : <BrandMark className="h-full w-full" />}
          </div>
          <span className="max-w-[55vw] truncate font-bold text-slate-900 dark:text-white">{school?.name ?? 'School'}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={toggleTheme}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={translate(language, 'Toggle dark mode')}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            ref={menuButtonRef}
            onClick={() => setMenuOpen(!menuOpen)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={translate(language, menuOpen ? 'Close menu' : 'Open menu')}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={translate(language, 'Main navigation')}
        >
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <aside
            id="mobile-navigation"
            ref={drawerRef}
            className="rtl-drawer absolute inset-y-0 left-0 flex w-72 max-w-[calc(100vw-1rem)] flex-col bg-white shadow-xl dark:bg-slate-900"
          >
            {brand}
            <div className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">
              <button
                ref={closeMenuRef}
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
                {translate(language, 'Close menu')}
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}

      <main className="rtl-main min-h-screen min-w-0 flex-1 px-3 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(4.25rem+env(safe-area-inset-top))] sm:px-4 lg:ml-60 lg:px-8 lg:pb-10 lg:pt-8">
        <div className="mx-auto w-full max-w-screen-2xl">
          {profile === null ? (
            <div className="flex items-center justify-center py-24">
              <Spinner className="h-8 w-8 text-primary-600" />
            </div>
          ) : (
            <Outlet />
          )}
        </div>
      </main>
    </div>
  );
}
