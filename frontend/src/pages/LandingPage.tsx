import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, BookOpenCheck, CalendarCheck2, ChartNoAxesCombined,
  Bell, BookOpen, CalendarDays, Check, ChevronRight, CircleDollarSign,
  ClipboardList, Clock3, FileBarChart, FileText, GraduationCap, Landmark,
  LifeBuoy, LockKeyhole, Megaphone, MessageCircle, ShieldCheck, UserRoundPlus,
  UsersRound, WalletCards,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { ThemeToggle } from '../components/ui';
import { api, errorMessage } from '../lib/api';

function decodePushKey(value: string) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const decoded = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}

function VisitorPushOptIn() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    setSupported(true);
    let active = true;
    void (async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        // A granted browser permission should not cause another opt-in prompt.
        // Restore the app subscription quietly when the browser has permission.
        if (!subscription && Notification.permission === 'granted') {
          const key = await api.notifications.pushKey();
          if (key.configured && key.public_key) {
            subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: decodePushKey(key.public_key),
            });
          }
        }
        if (subscription) {
          const value = subscription.toJSON();
          if (value.keys?.p256dh && value.keys.auth) {
            await api.notifications.subscribeVisitor({
              endpoint: subscription.endpoint,
              expirationTime: subscription.expirationTime,
              keys: { p256dh: value.keys.p256dh, auth: value.keys.auth },
            });
            if (active) setEnabled(true);
          }
        }
      } catch {
        // Keep the one header control available so the visitor can retry.
      }
    })();
    return () => { active = false; };
  }, []);

  const enable = async () => {
    setBusy(true);
    setMessage('');
    try {
      const registration = await navigator.serviceWorker.ready;
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      if (permission !== 'granted') throw new Error('Notifications were not enabled in your browser.');
      const key = await api.notifications.pushKey();
      if (!key.configured || !key.public_key) throw new Error('Browser notifications are not configured yet.');
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodePushKey(key.public_key) });
      const value = subscription.toJSON();
      if (!value.keys?.p256dh || !value.keys.auth) throw new Error('The browser did not provide valid push keys.');
      await api.notifications.subscribeVisitor({ endpoint: subscription.endpoint, expirationTime: subscription.expirationTime, keys: { p256dh: value.keys.p256dh, auth: value.keys.auth } });
      setEnabled(true);
      setMessage('Browser notifications are enabled.');
    } catch (cause) {
      setMessage(errorMessage(cause, 'Could not update notification settings.'));
    } finally {
      setBusy(false);
    }
  };

  if (!supported || enabled || Notification.permission === 'denied') return null;
  return <>
    <button
      type="button"
      onClick={() => void enable()}
      disabled={busy}
      title={message || 'Enable browser notifications'}
      aria-label={busy ? 'Enabling browser notifications' : 'Enable browser notifications'}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-primary-700 hover:text-primary-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-primary-500 dark:hover:text-primary-300 sm:w-auto sm:gap-2 sm:px-3"
    >
      <Bell className="h-4 w-4" aria-hidden="true" />
      <span className="hidden text-xs font-semibold sm:inline">{busy ? 'Saving...' : 'Alerts'}</span>
      <span className="sr-only">{busy ? 'Enabling browser notifications' : 'Enable browser notifications'}</span>
    </button>
    {message && <span role="status" className="sr-only">{message}</span>}
  </>;
}
function NewsletterSignup() {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    setError('');
    try {
      await api.newsletter.subscribe(email.trim());
      setStatus('Check your inbox for a confirmation link. You will only be subscribed after confirming.');
      setEmail('');
      setConsent(false);
    } catch (cause) {
      setError(errorMessage(cause, 'Newsletter signup could not be completed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  return <section aria-labelledby="newsletter-heading" className="max-w-xl">
    <h2 id="newsletter-heading" className="text-base font-semibold text-slate-900 dark:text-white">Saptech newsletter</h2>
    <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">Occasional product news and practical school management updates. Confirm by email to subscribe.</p>
    <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-3">
      <label htmlFor="newsletter-email" className="sr-only">Email address</label>
      <div className="flex flex-col gap-2 min-[420px]:flex-row">
        <input id="newsletter-email" className="input min-w-0 flex-1" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
        <button type="submit" disabled={busy || !consent} className="btn-primary shrink-0 justify-center">{busy ? 'Submitting…' : 'Subscribe'}</button>
      </div>
      <label className="flex items-start gap-2 text-xs leading-5 text-slate-500 dark:text-slate-400"><input type="checkbox" className="mt-1 accent-primary-700" checked={consent} onChange={(event) => setConsent(event.target.checked)} required /><span>I agree to receive occasional Saptech product and school management updates. I can unsubscribe at any time.</span></label>
      {status && <p role="status" className="text-xs leading-5 text-emerald-700 dark:text-emerald-300">{status}</p>}
      {error && <p role="alert" className="text-xs leading-5 text-red-700 dark:text-red-300">{error}</p>}
    </form>
  </section>;
}

const featureGroups = [
  {
    title: 'Students and families',
    copy: 'Follow each student from application through their time at school.',
    items: [
      { icon: UserRoundPlus, title: 'Admissions', copy: 'Track applications, attach documents, record decisions, and enrol accepted applicants.' },
      { icon: GraduationCap, title: 'Student records and history', copy: 'Keep student details, guardian contacts, class placement, and a record of progress, transfer, withdrawal, or graduation.' },
      { icon: UsersRound, title: 'Parent and student portal', copy: 'Give families access to the records and school information linked to their account.' },
      { icon: MessageCircle, title: 'Family communication', copy: 'Send class announcements and have private conversations between school staff and linked families.' },
    ],
  },
  {
    title: 'Teaching and learning',
    copy: 'Keep academic planning and classroom records in one place.',
    items: [
      { icon: UsersRound, title: 'Classes, subjects, and staff', copy: 'Set up classes and subjects, keep staff records, and assign class teachers.' },
      { icon: CalendarCheck2, title: 'Attendance', copy: 'Record daily attendance by class and review attendance history.' },
      { icon: BookOpenCheck, title: 'Exams and results', copy: 'Set up assessments, record marks, and apply the grading bands chosen by your school.' },
      { icon: CalendarDays, title: 'Academic calendar', copy: 'Bring term dates, exams, holidays, meetings, and school events together.' },
      { icon: Clock3, title: 'Class timetables', copy: 'Schedule lessons by class, subject, teacher, room, day, and time.' },
      { icon: BookOpen, title: 'Library', copy: 'Manage the catalog, checkouts, returns, renewals, reservations, overdue items, and fines.' },
    ],
  },
  {
    title: 'School operations',
    copy: 'Understand the day-to-day work and keep routine records moving.',
    items: [
      { icon: CircleDollarSign, title: 'Fees and payments', copy: 'Create fee items and invoices, record payments, apply tax, and follow balances in your school currency.' },
      { icon: ChartNoAxesCombined, title: 'School dashboard', copy: 'Review enrolment, attendance, academic activity, fee collection, and recent changes.' },
      { icon: FileBarChart, title: 'Reports and exports', copy: 'Filter and print or download attendance, academic, fee, and enrolment reports.' },
      { icon: FileText, title: 'Private files and photos', copy: 'Add school logos, staff and student profile photos, and admission documents.' },
      { icon: Landmark, title: 'School preferences', copy: 'Set your school identity, country, currency, time zone, week start, and grading scheme.' },
    ],
  },
  {
    title: 'Access and support',
    copy: 'Give people the right tools and make it easier to get help.',
    items: [
      { icon: ShieldCheck, title: 'Role-based access', copy: 'Staff permissions shape which pages, records, and actions each account can use.' },
      { icon: Bell, title: 'In-app and browser notifications', copy: 'Users can review relevant school updates in their inbox and opt in to web push on supported devices.' },
      { icon: Megaphone, title: 'Email updates', copy: 'Send school notices, account messages, and family updates through the configured email service.' },
      { icon: LifeBuoy, title: 'Help and support requests', copy: 'Read guides, contact support, and follow the status of requests from your account.' },
      { icon: LockKeyhole, title: 'Change history and school privacy', copy: 'Review important actions while school databases and family access remain separated by school and role.' },
    ],
  },
];

const dashboardItems = [
  { icon: ClipboardList, title: 'Class registers', detail: 'Attendance by class and date' },
  { icon: BookOpenCheck, title: 'Assessment results', detail: 'Marks and grading bands' },
  { icon: WalletCards, title: 'Fee collection', detail: 'Invoices, payments, balances' },
];

const reasons = [
  { icon: ChartNoAxesCombined, title: 'A clearer view of school activity', copy: 'Use the dashboard to review student numbers, attendance, academic progress, fee collection, and recent activity in one place.' },
  { icon: UsersRound, title: 'Useful to the whole school team', copy: 'Owners and administrators manage the school. Teachers, bursars, parents, and students can use accounts with role based access.' },
  { icon: Landmark, title: 'Set up for your school', copy: 'Choose your country, currency, time zone, grading scale, terms, classes, subjects, and school identity.' },
];

const safeguards = [
  ['School data isolation', 'A school account is kept separate from other schools in the system.'],
  ['Role based access', 'Permissions determine which records and actions each account can use.'],
  ['Private student files', 'Uploaded profile images and school files are served through protected access.'],
  ['Change history', 'Important record changes can be reviewed through audit history.'],
];

export default function LandingPage() {
  const scrollTo = useCallback((id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), []);

  return (
    <main className="min-h-screen bg-[#fffaf7] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-rose-100 bg-[#fffaf7] dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4 sm:px-8 lg:px-12">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="Saptech home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white p-0.5 dark:bg-slate-900"><BrandMark className="h-full w-full" /></span>
            <span className="text-lg font-bold tracking-tight sm:text-xl">saptech<span className="text-primary-700">.</span></span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 lg:flex" aria-label="Main navigation">
            <button onClick={() => scrollTo('features')} className="hover:text-primary-800 dark:hover:text-primary-300">Features</button>
            <button onClick={() => scrollTo('how-it-works')} className="hover:text-primary-800 dark:hover:text-primary-300">For your school</button>
            <button onClick={() => scrollTo('security')} className="hover:text-primary-800 dark:hover:text-primary-300">Data and access</button>
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <VisitorPushOptIn />
            <Link to="/login" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800 min-[400px]:inline-flex">Sign in</Link>
            <Link to="/register" className="inline-flex items-center gap-1.5 rounded-lg bg-primary-800 px-3 py-2.5 text-xs font-semibold text-white hover:bg-primary-900 sm:gap-2 sm:px-4 sm:text-sm">Create school account <ArrowRight className="h-4 w-4" /></Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <section id="top" className="border-b border-rose-100 bg-[#fff2eb] dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-[1fr_.95fr] lg:gap-16 lg:px-12 lg:pb-24 lg:pt-20">
        <div className="max-w-2xl">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[.16em] text-primary-800 dark:border-primary-900 dark:bg-slate-900 dark:text-primary-300"><span className="h-2 w-2 rounded-full bg-primary-700" /> School management, made clear</p>
          <h1 className="max-w-2xl text-[2.65rem] font-semibold leading-[1.06] tracking-[-.055em] text-slate-950 dark:text-white sm:text-6xl lg:text-[4.2rem]">Bring your school’s daily work into <span className="font-serif italic font-medium text-primary-800 dark:text-primary-300">one clear view.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-lg sm:leading-8">Saptech is a school management system for student records, admissions, attendance, exams, fees, and staff access. Keep everyday information together in one account for your school.</p>
          <div className="mt-8 flex flex-col gap-3 min-[440px]:flex-row">
            <Link to="/register" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary-800 px-5 py-3 text-sm font-semibold text-white hover:bg-primary-900">Register your school <ArrowRight className="h-4 w-4" /></Link>
            <button onClick={() => scrollTo('features')} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:border-primary-700 hover:text-primary-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-primary-500 dark:hover:text-primary-300">Explore the features <ArrowDown className="h-4 w-4" /></button>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">Already have a school account? <Link to="/login" className="font-semibold text-primary-800 underline-offset-4 hover:underline dark:text-primary-300">Sign in here</Link>.</p>
          <div className="mt-8 grid gap-3 border-t border-slate-200 pt-5 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300 min-[460px]:grid-cols-2">
            <span className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-primary-700" /> Separate school accounts</span>
            <span className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-primary-700" /> Role based staff access</span>
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl lg:mr-0">
          <div className="rounded-[1.6rem] border border-rose-200 bg-white p-3 shadow-[0_24px_70px_-38px_rgba(127,29,29,.35)] dark:border-slate-700 dark:bg-slate-900 sm:rounded-[2rem] sm:p-4">
            <div className="rounded-[1.2rem] bg-[#fff8f4] p-4 dark:bg-slate-800 sm:rounded-[1.5rem] sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-700 sm:pb-5">
                <div className="flex min-w-0 items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-800 text-white"><Landmark className="h-5 w-5" /></div><div className="min-w-0"><p className="text-sm font-bold text-slate-900 dark:text-slate-100">School overview</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">A practical view of the day</p></div></div>
                <span className="rounded-full border border-primary-900/10 bg-white px-2.5 py-1 text-[10px] font-semibold text-primary-900 dark:border-primary-800 dark:bg-slate-900 dark:text-primary-200 sm:text-xs">Dashboard</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900 sm:p-4"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500 dark:text-slate-400">Attendance</span><CalendarCheck2 className="h-4 w-4 text-primary-800 dark:text-primary-300" /></div><p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Class registers</p><p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Daily records by class</p></div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900 sm:p-4"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500 dark:text-slate-400">Academics</span><BookOpenCheck className="h-4 w-4 text-primary-800 dark:text-primary-300" /></div><p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Marks and exams</p><p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Results by class and term</p></div>
              </div>
              <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5">
                <div className="mb-3 flex items-center justify-between"><div><p className="text-sm font-bold">School operations</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Records your team can work with</p></div><ChartNoAxesCombined className="h-5 w-5 text-primary-800 dark:text-primary-300" /></div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">{dashboardItems.map(({ icon: Icon, title, detail }) => <div key={title} className="flex items-center gap-3 py-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-800 dark:bg-primary-950 dark:text-primary-200"><Icon className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{title}</p><p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{detail}</p></div><ChevronRight className="ml-auto h-4 w-4 shrink-0 text-slate-400" /></div>)}</div>
              </div>
              <p className="mt-3 text-center text-[10px] text-slate-500 dark:text-slate-400">Illustration of the areas you can manage in Saptech</p>
            </div>
          </div>
        </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid max-w-7xl divide-y divide-slate-200 px-5 py-2 dark:divide-slate-800 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-8 lg:px-12">
          {[
            ['One place', 'For core school records'],
            ['The right access', 'For each staff role'],
            ['Your school settings', 'Country, currency, and grading'],
          ].map(([title, detail]) => <div key={title} className="flex items-center gap-3 py-4 sm:justify-center sm:py-5"><Check className="h-4 w-4 text-primary-800 dark:text-primary-300" /><div><p className="text-sm font-semibold">{title}</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{detail}</p></div></div>)}
        </div>
      </section>

      <section className="border-y border-amber-200 bg-[#fff8e9] dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-12 sm:px-8 sm:py-16 md:grid-cols-[.8fr_1.2fr] md:items-center lg:px-12">
        <div><p className="text-xs font-bold uppercase tracking-[.17em] text-primary-800 dark:text-primary-300">Welcome</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Welcome to Saptech</h2></div>
        <div><p className="text-base leading-7 text-slate-600 dark:text-slate-300">Running a school means keeping track of people, learning, communication, and finances every day. Saptech gives your team a shared workspace for those jobs, with family access and staff permissions shaped around your school.</p><Link to="/register" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary-800 hover:underline dark:text-primary-300">Create your school workspace <ArrowRight className="h-4 w-4" /></Link></div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
        <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.17em] text-primary-800 dark:text-primary-300">What your school can do</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">The work behind a well-run school.</h2><p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">Explore the tools available to your school team and families. Access to each area follows the account&apos;s role and the records linked to it.</p></div>
        <div className="mt-10 space-y-12">{featureGroups.map((group) => <section key={group.title} aria-label={group.title}><div className="mb-5"><h3 className="text-xl font-semibold text-slate-900 dark:text-white">{group.title}</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{group.copy}</p></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{group.items.map(({ icon: Icon, title, copy }) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"><span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-50 text-primary-900 dark:bg-primary-950 dark:text-primary-200"><Icon className="h-5 w-5" /></span><h4 className="mt-4 font-semibold text-slate-900 dark:text-white">{title}</h4><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{copy}</p></article>)}</div></section>)}</div>
      </section>

      <section id="how-it-works" className="border-y border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-20 md:grid-cols-[.85fr_1.15fr] md:items-start lg:px-12 lg:py-24">
          <div className="md:sticky md:top-8"><p className="text-xs font-bold uppercase tracking-[.17em] text-primary-800 dark:text-primary-300">Made for school teams</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">A shared system with clear responsibilities.</h2><p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">School owners can oversee how things are going. Staff use the tools relevant to their work. Families can get access to the student information shared with their account.</p><Link to="/register" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary-800 hover:underline dark:text-primary-300">Set up a school account <ArrowRight className="h-4 w-4" /></Link></div>
          <div className="space-y-3">{reasons.map(({ icon: Icon, title, copy }, index) => <article key={title} className="flex gap-4 rounded-2xl border border-slate-200 bg-[#f9faf8] p-5 dark:border-slate-800 dark:bg-slate-950 sm:p-6"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-primary-900 dark:bg-slate-900 dark:text-primary-200"><Icon className="h-5 w-5" /></span><div><p className="text-xs font-bold text-primary-800 dark:text-primary-300">0{index + 1}</p><h3 className="mt-1 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{copy}</p></div></article>)}</div>
        </div>
      </section>

      <section id="security" className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-20 md:grid-cols-[.9fr_1.1fr] md:items-center lg:px-12 lg:py-24">
        <div><span className="grid h-12 w-12 place-items-center rounded-xl bg-primary-100 text-primary-900 dark:bg-primary-950 dark:text-primary-200"><LockKeyhole className="h-5 w-5" /></span><p className="mt-5 text-xs font-bold uppercase tracking-[.17em] text-primary-800 dark:text-primary-300">Privacy and control</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">School information belongs to your school.</h2><p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">Student and finance records need careful handling. Saptech separates school accounts and uses staff roles to control access to sensitive information.</p><Link to="/privacy" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary-800 hover:underline dark:text-primary-300">Read the privacy notice <ArrowRight className="h-4 w-4" /></Link></div>
        <div className="grid gap-3 sm:grid-cols-2">{safeguards.map(([title, copy]) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><ShieldCheck className="h-5 w-5 text-primary-800 dark:text-primary-300" /><h3 className="mt-3 text-sm font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{copy}</p></article>)}</div>
      </section>

      <section className="border-y border-primary-950 bg-primary-950 text-white dark:border-black dark:bg-black">
        <div className="mx-auto max-w-7xl px-5 py-14 text-center sm:px-8 sm:py-16 lg:px-12"><FileText className="mx-auto h-6 w-6 text-accent-300" /><h2 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">Give your school a better way to stay organised.</h2><p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-rose-100">Create a school account and set up your classes, terms, staff, and school preferences.</p><Link to="/register" className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent-400 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-accent-300">Get started with Saptech <ArrowRight className="h-4 w-4" /></Link></div>
      </section>

      <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-9 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(300px,.9fr)] lg:gap-12 lg:px-12">
          <div>
            <Link to="/" className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f7f8f5] p-0.5 dark:bg-slate-800"><BrandMark className="h-full w-full" /></span>Saptech</Link>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">School records, attendance, academics, and fees.</p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">SapSMS is a product of <a href="https://saptechug.com" className="font-semibold text-primary-800 underline-offset-4 hover:underline dark:text-primary-300">Saptech UG</a>.</p>
            <nav aria-label="Footer" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-500 dark:text-slate-400"><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/login">Sign in</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/platform/login">Platform admin</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/register">Register</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/help">Help and guides</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/support">Contact support</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/privacy">Privacy</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/legal/terms">Terms</Link></nav>
          </div>
          <NewsletterSignup />
        </div>
      </footer>
    </main>
  );
}
