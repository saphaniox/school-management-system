import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { ThemeProvider } from './lib/theme';
import AppLayout from './components/AppLayout';
import { Spinner } from './components/ui';
import ToastViewport from './components/ToastViewport';

const AuthScreen = lazy(() => import('./pages/AuthScreen'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const PasswordRecovery = lazy(() => import('./pages/PasswordRecovery'));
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
const ProfileSettings = lazy(() => import('./pages/ProfileSettings'));
const ChangePassword = lazy(() => import('./pages/ChangePassword'));
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation'));
const PlatformAdminApp = lazy(() => import('./pages/PlatformAdminApp'));
const StudentPortal = lazy(() => import('./pages/StudentPortal'));
const AcceptPortalInvitation = lazy(() => import('./pages/AcceptPortalInvitation'));
const PrivacyNotice = lazy(() => import('./pages/PrivacyNotice'));
const SupportPage = lazy(() => import('./pages/SupportPage'));
const SchoolData = lazy(() => import('./pages/SchoolData'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const NotificationSettings = lazy(() => import('./pages/NotificationSettings'));
const NewsletterAction = lazy(() => import('./pages/NewsletterAction'));
const HelpPage = lazy(() => import('./pages/HelpPage'));
const AcademicCalendar = lazy(() => import('./pages/AcademicCalendar'));
const Timetable = lazy(() => import('./pages/Timetable'));
const Reports = lazy(() => import('./pages/Reports'));
const StudentLifecycle = lazy(() => import('./pages/StudentLifecycle'));
const SupportRequests = lazy(() => import('./pages/SupportRequests'));
const Library = lazy(() => import('./pages/Library'));
const Admissions = lazy(() => import('./pages/Admissions'));
const StudentProgression = lazy(() => import('./pages/StudentProgression'));
const Messages = lazy(() => import('./pages/Messages'));

const publicSeoPages: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Saptech School Management System | School Management Software',
    description: 'Saptech helps schools manage admissions, student records, attendance, exams, fees, library loans, staff, and family communication in one school management system.',
  },
  '/help': {
    title: 'Help and User Guides | Saptech School Management System',
    description: 'Find practical guides for school setup, student records, admissions, attendance, exams, fees, library, family access, and reports in Saptech.',
  },
  '/support': {
    title: 'Contact Saptech Support | School Management System',
    description: 'Contact Saptech for help with the school management system, account access, setup, and technical issues.',
  },
  '/privacy': {
    title: 'Privacy Notice | Saptech School Management System',
    description: 'Read how Saptech School Management System handles school account, student, family, and website information.',
  },
  '/legal/terms': {
    title: 'Terms of Service | Saptech School Management System',
    description: 'Review the terms for using Saptech School Management System and its school, staff, student, and family account features.',
  },
};

function ProtectedApp() {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
        <Spinner className="h-10 w-10 text-primary-600" />
      </div>
    );
  }
  if (!profile) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthScreen initialMode="signin" />} />
        <Route path="/register" element={<AuthScreen initialMode="signup" />} />
        <Route path="/forgot-password" element={<PasswordRecovery mode="request" />} />
        <Route path="/reset-password" element={<PasswordRecovery mode="reset" />} />
        <Route path="/privacy" element={<PrivacyNotice />} />
        <Route path="/legal/terms" element={<TermsOfService />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }
  if (profile.must_change_password) return <ChangePassword />;
  if (profile.role === 'parent' || profile.role === 'student') return (
    <Routes>
      <Route path="/notifications" element={<Navigate to="/" replace />} />
      <Route path="/support-requests" element={<SupportRequests />} />
      <Route path="/messages" element={<Messages />} />
      <Route path="*" element={<StudentPortal />} />
    </Routes>
  );

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/students" element={profile.role === 'bursar' ? <Navigate to="/fees" replace /> : <Students />} />
        <Route path="/students/:id/history" element={['school_owner', 'school_admin', 'headteacher', 'teacher', 'bursar'].includes(profile.role) ? <StudentLifecycle /> : <Navigate to="/" replace />} />
        <Route path="/classes" element={<Classes />} />
        <Route path="/attendance" element={['school_owner', 'school_admin', 'headteacher', 'teacher'].includes(profile.role) ? <AttendancePage /> : <Navigate to="/" replace />} />
        <Route path="/exams" element={['school_owner', 'school_admin', 'headteacher', 'teacher'].includes(profile.role) ? <Exams /> : <Navigate to="/" replace />} />
        <Route path="/fees" element={profile.role === 'teacher' ? <Navigate to="/" replace /> : <Fees />} />
        <Route path="/staff" element={['school_owner', 'school_admin', 'headteacher'].includes(profile.role) ? <Staff /> : <Navigate to="/" replace />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/calendar" element={['school_owner', 'school_admin', 'headteacher', 'teacher'].includes(profile.role) ? <AcademicCalendar /> : <Navigate to="/" replace />} />
        <Route path="/timetable" element={['school_owner', 'school_admin', 'headteacher'].includes(profile.role) ? <Timetable /> : <Navigate to="/" replace />} />
        <Route path="/library" element={['school_owner', 'school_admin', 'headteacher', 'bursar', 'teacher'].includes(profile.role) ? <Library /> : <Navigate to="/" replace />} />
        <Route path="/admissions" element={['school_owner', 'school_admin', 'headteacher'].includes(profile.role) ? <Admissions /> : <Navigate to="/" replace />} />
        <Route path="/student-progression" element={['school_owner', 'school_admin', 'headteacher'].includes(profile.role) ? <StudentProgression /> : <Navigate to="/" replace />} />
        <Route path="/messages" element={['school_owner', 'school_admin', 'headteacher', 'teacher'].includes(profile.role) ? <Messages /> : <Navigate to="/" replace />} />
        <Route path="/reports" element={['school_owner', 'school_admin', 'headteacher', 'bursar', 'teacher'].includes(profile.role) ? <Reports /> : <Navigate to="/" replace />} />
        <Route path="/support-requests" element={<SupportRequests />} />
        <Route path="/announcements" element={<Announcements />} />
        <Route path="/settings" element={['school_owner', 'school_admin'].includes(profile.role) ? <Settings /> : <Navigate to="/" replace />} />
        <Route path="/profile" element={<ProfileSettings />} />
        <Route path="/school-data" element={['school_owner', 'school_admin'].includes(profile.role) ? <SchoolData /> : <Navigate to="/" replace />} />
        <Route path="/notifications" element={['school_owner', 'school_admin'].includes(profile.role) ? <NotificationSettings /> : <Navigate to="/" replace />} />
        <Route path="/privacy" element={<PrivacyNotice />} />
        <Route path="/legal/terms" element={<TermsOfService />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function AppRouter() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);
  useEffect(() => {
    const page = publicSeoPages[location.pathname];
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (robots) robots.content = page ? 'index, follow, max-image-preview:large' : 'noindex, nofollow';
    document.title = page?.title ?? 'Saptech School Management System';

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (page) {
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.append(canonical);
      }
      canonical.href = new URL(location.pathname, window.location.origin).href;
    } else canonical?.remove();

    if (!page) return;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = page.description;
    const socialTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
    if (socialTitle) socialTitle.content = page.title;
    const socialDescription = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');
    if (socialDescription) socialDescription.content = page.description;
    const socialUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (socialUrl) socialUrl.content = new URL(location.pathname, window.location.origin).href;
    const twitterTitle = document.querySelector<HTMLMetaElement>('meta[name="twitter:title"]');
    if (twitterTitle) twitterTitle.content = page.title;
    const twitterDescription = document.querySelector<HTMLMetaElement>('meta[name="twitter:description"]');
    if (twitterDescription) twitterDescription.content = page.description;
  }, [location.pathname]);
  if (location.pathname.startsWith('/platform')) return <PlatformAdminApp />;
  if (location.pathname === '/accept-invitation') return <AcceptInvitation />;
  if (location.pathname === '/accept-portal-invitation') return <AcceptPortalInvitation />;
  if (location.pathname.startsWith('/newsletter/')) return <NewsletterAction />;
  if (location.pathname === '/help') return <HelpPage />;
  return <ProtectedApp />;
}

export default function App() {
  // Keep invitation and email links sent before the clean-URL update working.
  if (window.location.hash.startsWith('#/')) {
    const legacyRoute = new URL(window.location.hash.slice(1), window.location.origin);
    window.history.replaceState(null, '', `${legacyRoute.pathname}${legacyRoute.search}${legacyRoute.hash}`);
  }
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastViewport />
        <BrowserRouter>
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
                <Spinner className="h-10 w-10 text-primary-600" />
              </div>
            }
          >
            <AppRouter />
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
