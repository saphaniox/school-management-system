import { Link } from 'react-router-dom';
import { useCallback } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarCheck2,
  Check,
  GraduationCap,
  Landmark,
  Menu,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { ThemeToggle } from '../components/ui';

const features = [
  { icon: GraduationCap, title: 'Student records', copy: 'Add learners, place them in classes, and keep guardian contacts up to date.' },
  { icon: CalendarCheck2, title: 'Attendance', copy: 'Choose a class and date, then mark each learner present, absent, late, or excused.' },
  { icon: BookOpenCheck, title: 'Exams and marks', copy: 'Set up exams, enter marks, and use the grading bands set by your school.' },
  { icon: WalletCards, title: 'Fees and payments', copy: 'Create fee structures, record payments, and check what is still owed.' },
];

export default function LandingPage() {
  const scrollToFeatures = useCallback(() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }), []);
  return (
    <main className="min-h-screen overflow-hidden bg-[#f7f8f5] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
        <Link to="/" className="flex items-center gap-3" aria-label="Saptech home">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white p-0.5"><BrandMark className="h-full w-full" /></span>
          <span className="text-xl font-bold tracking-tight">saptech<span className="text-primary-700">.</span></span>
        </Link>
        <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex" aria-label="Main navigation">
          <button onClick={() => document.getElementById('platform')?.scrollIntoView({ behavior: 'smooth' })} className="transition hover:text-primary-800">Overview</button>
          <button onClick={scrollToFeatures} className="transition hover:text-primary-800">Features</button>
          <button onClick={() => document.getElementById('security')?.scrollIntoView({ behavior: 'smooth' })} className="transition hover:text-primary-800">Data and access</button>
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/login" className="hidden rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800 sm:inline-flex">Sign in</Link>
          <Link to="/register" className="inline-flex items-center gap-2 rounded-xl bg-primary-800 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary-900/15 transition hover:bg-primary-900">Register school <ArrowRight className="h-4 w-4" /></Link>
          <ThemeToggle />
          <button onClick={scrollToFeatures} className="ml-1 grid h-10 w-10 place-items-center rounded-xl text-slate-600 dark:text-slate-300 md:hidden" aria-label="Jump to platform features"><Menu className="h-5 w-5" /></button>
        </div>
      </header>

      <section id="platform" className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-12 sm:px-8 md:pb-28 md:pt-20 lg:grid-cols-[1.04fr_.96fr] lg:px-12">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-primary-900/10 bg-white/80 px-3.5 py-2 text-xs font-semibold uppercase tracking-[.14em] text-primary-900 shadow-sm dark:border-primary-900 dark:bg-slate-900/90 dark:text-primary-200"><span className="h-2 w-2 rounded-full bg-primary-500" /> School administration</div>
          <h1 className="text-5xl font-semibold leading-[1.04] tracking-[-.055em] text-slate-950 dark:text-white sm:text-6xl lg:text-[4.5rem]">Keep the day-to-day <span className="font-serif italic font-medium text-primary-800 dark:text-primary-300">school work</span> in order.</h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600 dark:text-slate-300">Manage student records, attendance, exams, and fees from your school account. Give staff access to the parts of the system they need for their work.</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link to="/register" className="inline-flex items-center justify-center gap-3 rounded-xl bg-primary-800 px-6 py-4 text-sm font-semibold text-white shadow-xl shadow-primary-900/15 transition hover:-translate-y-0.5 hover:bg-primary-900">Register your school <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/login" className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-4 text-sm font-semibold text-slate-700 transition hover:border-primary-800 hover:text-primary-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-primary-500 dark:hover:text-primary-300">Already use Saptech? Sign in</Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-primary-700" /> Separate account for each school</span>
            <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-primary-700" /> Staff permissions by role</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-xl lg:mr-0">
          <div className="relative rounded-[2rem] border border-white bg-white p-3 shadow-[0_30px_90px_-35px_rgba(15,53,42,.32)] dark:border-slate-700 dark:bg-slate-900 sm:p-4">
            <div className="rounded-[1.45rem] bg-[#f4f7f3] p-4 dark:bg-slate-800 sm:p-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-5 dark:border-slate-700">
                <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-800 text-white"><Landmark className="h-5 w-5" /></div><div><p className="text-sm font-bold text-slate-900 dark:text-slate-100">School dashboard</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Your main school records</p></div></div>
                <span className="rounded-full bg-primary-100 px-3 py-1 text-xs font-semibold text-primary-800">Saptech</span>
              </div>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 py-5">
                <div className="rounded-2xl bg-white p-4 dark:bg-slate-900"><p className="text-xs font-medium text-slate-500 dark:text-slate-400">Students</p><p className="mt-2 text-lg font-semibold tracking-tight">Class lists</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Learner and guardian details</p></div>
                <div className="rounded-2xl bg-primary-800 p-4 text-white"><p className="text-xs font-medium text-primary-100">Attendance</p><p className="mt-2 text-lg font-semibold tracking-tight">Class register</p><p className="mt-1 text-xs text-primary-100">Present, absent, late, excused</p></div>
              </div>
              <div className="rounded-2xl bg-white p-4 dark:bg-slate-900 sm:p-5">
                <div className="mb-4"><p className="text-sm font-bold">Other sections</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Available from the menu</p></div>
                <div className="space-y-3">
                  {[['Classes and terms', 'Set up classes and school terms'], ['Exams and marks', 'Enter and review results'], ['Fees and payments', 'Record fees and payments']].map(([title, subtitle], index) => <div key={title} className="flex items-center gap-3 rounded-xl bg-[#f7f8f5] px-3 py-3 dark:bg-slate-800"><span className={`grid h-9 w-9 place-items-center rounded-xl ${index === 1 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'bg-primary-100 text-primary-800 dark:bg-primary-950 dark:text-primary-200'}`}>{index === 2 ? <WalletCards className="h-4 w-4" /> : index === 1 ? <BookOpenCheck className="h-4 w-4" /> : <CalendarCheck2 className="h-4 w-4" />}</span><div className="min-w-0"><p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{title}</p><p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p></div><Check className="ml-auto h-4 w-4 text-primary-700 dark:text-primary-300" /></div>)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-y border-slate-200/70 bg-white py-20 dark:border-slate-800 dark:bg-slate-900 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-primary-800 dark:text-primary-300">What Saptech helps you manage</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">The work your school handles every day.</h2><p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">Keep common school tasks and records in one system, with access based on each staff member’s role.</p></div>
          <div className="mt-11 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{features.map(({ icon: Icon, title, copy }) => <article key={title} className="rounded-2xl border border-slate-200 bg-[#fbfcfa] p-6 transition hover:-translate-y-1 hover:border-primary-200 hover:shadow-lg hover:shadow-primary-900/5 dark:border-slate-700 dark:bg-slate-800"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary-100 text-primary-900 dark:bg-primary-950 dark:text-primary-200"><Icon className="h-5 w-5" /></span><h3 className="mt-5 font-semibold text-slate-900 dark:text-slate-100">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{copy}</p></article>)}</div>
        </div>
      </section>

      <section id="security" className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-8 md:grid-cols-[.9fr_1.1fr] md:items-center md:py-24 lg:px-12">
        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-primary-800 dark:text-primary-300">Access and data</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">School information stays in its own account.</h2><p className="mt-5 leading-7 text-slate-600 dark:text-slate-300">Each school has a separate database. Staff permissions control who can view or change sensitive records.</p><Link to="/register" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-primary-800 hover:text-primary-950 dark:text-primary-300 dark:hover:text-primary-200">Register your school <ArrowRight className="h-4 w-4" /></Link></div>
        <div className="grid gap-3 sm:grid-cols-2">{[['Separate school databases', 'Each school’s records are stored separately.'], ['Staff permissions', 'Access to student, academic, and finance records depends on role.'], ['Private uploads', 'Files require sign-in and school access.'], ['Audit records', 'Changes to school records are logged.']].map(([title, copy]) => <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"><ShieldCheck className="h-5 w-5 text-primary-800 dark:text-primary-300" /><h3 className="mt-4 text-sm font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{copy}</p></div>)}</div>
      </section>

      <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"><div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-7 text-sm text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12"><span className="font-semibold text-slate-800 dark:text-slate-200">Saptech</span><span>School records, attendance, academics, and fees.</span><div className="flex flex-wrap gap-5"><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/login">Sign in</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/register">Register school</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/support">Support</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/privacy">Privacy</Link><Link className="hover:text-primary-800 dark:hover:text-primary-300" to="/legal/terms">Terms</Link></div></div></footer>
    </main>
  );
}
