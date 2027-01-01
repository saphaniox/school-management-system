import { useEffect, useState } from 'react';
import { BookOpenCheck, CalendarCheck2, LogOut, WalletCards } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { StudentPortalSummary } from '../lib/models';
import { useAuth } from '../lib/auth';
import { Spinner, StatusBadge, ThemeToggle } from '../components/ui';
import PersonAvatar from '../components/PersonAvatar';
import BrandMark from '../components/BrandMark';
import { Link } from 'react-router-dom';
import { Bell, CircleHelp } from 'lucide-react';

export default function StudentPortal() {
  const { profile, school, signOut } = useAuth();
  const [summary, setSummary] = useState<StudentPortalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.studentPortal().then((data) => { if (active) setSummary(data); })
      .catch((loadError: unknown) => { if (active) setError(errorMessage(loadError, 'Could not load your school information.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const leave = async () => {
    const result = await signOut();
    if (result) setSignOutError(result);
  };
  const student = (id: string) => summary?.students.find((item) => item.id === id);
  const money = (value: number | string) => new Intl.NumberFormat(undefined, { style: 'currency', currency: school?.currency ?? 'UGX' }).format(Number(value));

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 sm:h-10 sm:w-10">{school?.logo_url ? <img src={school.logo_url} alt="" className="h-full w-full object-contain" /> : <BrandMark className="h-full w-full" />}</div><div className="min-w-0"><p className="truncate text-sm font-semibold sm:text-base">{school?.name ?? 'School'}</p><p className="truncate text-xs text-slate-500 dark:text-slate-400">Family portal</p></div></div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2"><Link to="/help" className="btn-secondary px-2.5 sm:px-3" aria-label="Help and guides" title="Help and guides"><CircleHelp className="h-4 w-4" /><span className="hidden lg:inline">Help</span></Link><Link to="/notifications" className="btn-secondary px-2.5 sm:px-3" aria-label="Notifications" title="Notifications"><Bell className="h-4 w-4" /><span className="hidden sm:inline">Notifications</span></Link><ThemeToggle /><button className="btn-secondary px-2.5 sm:px-4" aria-label="Sign out" onClick={() => void leave()}><LogOut className="h-4 w-4" /><span className="hidden min-[380px]:inline">Sign out</span></button></div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-6 sm:px-8 sm:py-10">
        <div className="mb-7"><p className="text-sm text-slate-500 dark:text-slate-400">Signed in as {profile?.full_name}</p><h1 className="mt-1 text-2xl font-bold">School information</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Records shared by your school administrator.</p></div>
        {signOutError && <p role="alert" className="mb-4 text-sm text-red-700">{signOutError}</p>}
        {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
        {loading ? <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div> : summary && <>
          {summary.students.length === 0 ? <div className="card p-8 text-center"><h2 className="font-semibold">No student records are linked yet</h2><p className="mt-2 text-sm text-slate-500">Contact the school administrator if you expected to see a student here.</p></div> : <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {summary.students.map((item) => <article key={item.id} className="card flex items-center gap-4 p-5"><PersonAvatar name={`${item.first_name} ${item.last_name}`} photoUrl={item.photo_url} className="h-14 w-14" /><div className="min-w-0"><h2 className="truncate font-semibold">{item.first_name} {item.last_name}</h2><p className="mt-1 text-sm text-slate-500">{item.class_name ?? 'Class not assigned'}{item.admission_no ? ` · ${item.admission_no}` : ''}</p></div></article>)}
            </section>
            <section className="mt-7 grid gap-5 lg:grid-cols-2">
              <div className="card overflow-hidden"><div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800"><CalendarCheck2 className="h-5 w-5 text-primary-700" /><h2 className="font-semibold">Recent attendance</h2></div>{summary.attendance.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{summary.attendance.slice(0, 12).map((entry, index) => <div key={`${entry.student_id}-${entry.date}-${index}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span>{student(entry.student_id)?.first_name} {student(entry.student_id)?.last_name} · {new Date(entry.date).toLocaleDateString()}</span><StatusBadge status={entry.status} /></div>)}</div> : <p className="px-5 py-6 text-sm text-slate-500">No attendance has been recorded yet.</p>}</div>
              <div className="card overflow-hidden"><div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800"><BookOpenCheck className="h-5 w-5 text-primary-700" /><h2 className="font-semibold">Exam results</h2></div>{summary.marks.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{summary.marks.slice(0, 12).map((mark, index) => <div key={`${mark.student_id}-${mark.exam_name}-${index}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span className="min-w-0 truncate">{student(mark.student_id)?.first_name} {student(mark.student_id)?.last_name} · {mark.exam_name}{mark.subject_name ? ` · ${mark.subject_name}` : ''}</span><strong className="shrink-0">{mark.score ?? '—'} / {mark.max_marks}</strong></div>)}</div> : <p className="px-5 py-6 text-sm text-slate-500">No exam results have been recorded yet.</p>}</div>
              <div className="card overflow-hidden"><div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800"><WalletCards className="h-5 w-5 text-primary-700" /><h2 className="font-semibold">Fees</h2></div>{summary.invoices.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{summary.invoices.slice(0, 12).map((invoice) => <div key={invoice.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span>{student(invoice.student_id)?.first_name} {student(invoice.student_id)?.last_name} · {invoice.category}</span><span className="text-right"><strong className="block">{money(invoice.total_amount)}</strong><span className="text-xs text-slate-500">{invoice.status}</span></span></div>)}</div> : <p className="px-5 py-6 text-sm text-slate-500">No fee statements are available.</p>}</div>
              <div className="card overflow-hidden"><div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h2 className="font-semibold">School announcements</h2></div>{summary.announcements.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{summary.announcements.slice(0, 8).map((announcement) => <article key={announcement.id} className="px-5 py-4"><h3 className="font-medium">{announcement.title}</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-400">{announcement.body}</p><p className="mt-2 text-xs text-slate-400">{new Date(announcement.created_at).toLocaleDateString()}</p></article>)}</div> : <p className="px-5 py-6 text-sm text-slate-500">There are no announcements.</p>}</div>
            </section>
          </>}
        </>}
      </main>
    </div>
  );
}
