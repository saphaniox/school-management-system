import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { ThemeProvider } from './lib/theme';
import AppLayout from './components/AppLayout';
import { Spinner } from './components/ui';

const AuthScreen = lazy(() => import('./pages/AuthScreen'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Students = lazy(() => import('./pages/Students'));
const Classes = lazy(() => import('./pages/Classes'));
const AttendancePage = lazy(() => import('./pages/Attendance'));
const Exams = lazy(() => import('./pages/Exams'));
const Fees = lazy(() => import('./pages/Fees'));
const Staff = lazy(() => import('./pages/Staff'));
const Terms = lazy(() => import('./pages/Terms'));
const Announcements = lazy(() => import('./pages/Announcements'));
const Settings = lazy(() => import('./pages/Settings'));
const ChangePassword = lazy(() => import('./pages/ChangePassword'));
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation'));
const PlatformAdminApp = lazy(() => import('./pages/PlatformAdminApp'));

function ProtectedApp() {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
        <Spinner className="h-10 w-10 text-primary-600" />
      </div>
    );
  }
  if (!profile) return <AuthScreen />;
  if (profile.must_change_password) return <ChangePassword />;

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/students" element={<Students />} />
        <Route path="/classes" element={<Classes />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/exams" element={<Exams />} />
        <Route path="/fees" element={<Fees />} />
        <Route path="/staff" element={<Staff />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/announcements" element={<Announcements />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function AppRouter() {
  const location = useLocation();
  if (location.pathname.startsWith('/platform')) return <PlatformAdminApp />;
  if (location.pathname === '/accept-invitation') return <AcceptInvitation />;
  return <ProtectedApp />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HashRouter>
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
                <Spinner className="h-10 w-10 text-primary-600" />
              </div>
            }
          >
            <AppRouter />
          </Suspense>
        </HashRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
