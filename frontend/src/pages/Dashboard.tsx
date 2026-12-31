import { useEffect, useState } from 'react';
import { Activity, BookOpenCheck, CalendarCheck2, CircleAlert, School, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { formatMoney, type DashboardSummary } from '../lib/models';
import { useAuth } from '../lib/auth';
import { dateInTimeZone } from '../lib/dates';
import { PageHeader, Spinner, ErrorNote, EmptyState } from '../components/ui';

function dateLabel(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function activityLabel(action: string, entity: string) {
  const verb: Record<string, string> = { create: 'created', update: 'updated', delete: 'removed', upsert: 'recorded', upload: 'uploaded' };
  return `${verb[action] ?? action} ${entity.replace(/_/g, ' ')}`;
}

export default function Dashboard() {
  const { school, profile } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!school) return;
    let active = true;
    setLoading(true);
    setError(null);
    api.dashboard(dateInTimeZone(school.timezone))
      .then((data) => { if (active) setSummary(data); })
      .catch((err: unknown) => { if (active) setError(errorMessage(err, 'Failed to load dashboard.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [school]);

  if (loading) return <div className="flex justify-center py-24"><Spinner className="h-8 w-8 text-primary-600" /></div>;
  if (error) return <ErrorNote message={error} />;
  if (!summary || !school) return null;

  const today = summary.attendance[summary.attendance.length - 1];
  const finance = summary.finance;
  const financeOnly = profile?.role === 'bursar';
  const attendanceRate = today?.rate;
  const collectionRate = finance && finance.billed > 0 ? Math.round((finance.collected / finance.billed) * 100) : null;
  const alerts = [
    ...(!financeOnly && today && today.classes_unmarked > 0
      ? [{ label: `Attendance has not been recorded for ${today.classes_unmarked} ${today.classes_unmarked === 1 ? 'class' : 'classes'} today.`, to: '/attendance' }]
      : []),
    ...(!financeOnly && summary.students.without_class > 0
      ? [{ label: `${summary.students.without_class} active ${summary.students.without_class === 1 ? 'student has' : 'students have'} no class assigned.`, to: '/students' }]
      : []),
    ...(!financeOnly && summary.classes.without_teacher > 0
      ? [{ label: `${summary.classes.without_teacher} ${summary.classes.without_teacher === 1 ? 'class has' : 'classes have'} no class teacher.`, to: '/classes' }]
      : []),
    ...(!financeOnly && !summary.current_term ? [{ label: 'There is no current academic term set.', to: '/terms' }] : []),
    ...(finance && finance.open_invoices > 0
      ? [{ label: `${finance.open_invoices} invoices still have a balance.`, to: '/fees' }]
      : []),
  ];
  const metrics = [
    { label: 'Active students', value: summary.students.active.toLocaleString(), note: `${summary.students.enrolled_30_days} enrolled in the last 30 days`, icon: Users, color: 'text-primary-700 bg-primary-50 dark:bg-primary-950 dark:text-primary-300' },
    { label: 'Classes', value: summary.classes.total.toLocaleString(), note: summary.staff ? `${summary.classes.without_teacher} without a class teacher` : 'Assigned school classes', icon: School, color: 'text-sky-700 bg-sky-50 dark:bg-sky-950 dark:text-sky-300' },
    ...(summary.staff ? [{ label: 'Staff', value: summary.staff.total.toLocaleString(), note: `${summary.staff.teachers} teaching staff`, icon: Users, color: 'text-violet-700 bg-violet-50 dark:bg-violet-950 dark:text-violet-300' }] : []),
    ...(summary.attendance.length ? [{ label: 'Attendance today', value: attendanceRate === null || attendanceRate === undefined ? 'Not taken' : `${attendanceRate}%`, note: today?.total ? `${today.present} of ${today.total} marked present or late` : 'No attendance recorded today', icon: CalendarCheck2, color: 'text-amber-700 bg-amber-50 dark:bg-amber-950 dark:text-amber-300' }] : []),
    ...(summary.academics ? [{ label: 'Average exam score', value: summary.academics.average_percent === null ? 'No results' : `${summary.academics.average_percent}%`, note: `${summary.academics.marked.toLocaleString()} marked results`, icon: BookOpenCheck, color: 'text-indigo-700 bg-indigo-50 dark:bg-indigo-950 dark:text-indigo-300' }] : []),
    ...(finance ? [{ label: 'Fees collected', value: formatMoney(finance.collected, school.currency), note: `${collectionRate ?? 0}% of invoiced fees`, icon: Wallet, color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-300' }] : []),
  ];

  return (
    <div className="min-w-0">
      <PageHeader title={school.name} subtitle={`${summary.current_term?.name ?? 'No current term'} · School overview · ${dateLabel(summary.date)}`} />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="School summary">
        {metrics.map(({ label, value, note, icon: Icon, color }) => (
          <article key={label} className="card min-w-0 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3"><p className="text-sm text-slate-500 dark:text-slate-400">{label}</p><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${color}`}><Icon className="h-4 w-4" /></span></div>
            <p className="mt-4 truncate text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
          </article>
        ))}
      </section>

      {(summary.attendance.length > 0 || finance) && <section className={`mt-5 grid grid-cols-1 gap-4 ${summary.attendance.length > 0 && finance ? '2xl:grid-cols-2' : ''}`}>
        {summary.attendance.length > 0 && <article className="card min-w-0 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-900 dark:text-white">Attendance trend</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Daily attendance over the last seven days</p></div><CalendarCheck2 className="h-5 w-5 shrink-0 text-slate-400" /></div>
          <div className="mt-6 flex h-40 items-end justify-between gap-2" role="img" aria-label="Attendance rate for the last seven days">
            {summary.attendance.map((day) => <div key={day.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{day.rate === null ? '—' : `${day.rate}%`}</span>
              <div className="flex h-24 w-full max-w-10 items-end overflow-hidden rounded-t-md bg-slate-100 dark:bg-slate-800"><div className="w-full rounded-t-md bg-primary-600" style={{ height: `${day.rate === null ? 0 : Math.max(day.rate, 4)}%` }} /></div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{dateLabel(day.date)}</span>
            </div>)}
          </div>
          {!summary.attendance.some((day) => day.total > 0) && <p className="mt-2 text-center text-xs text-slate-500">No registers have been recorded this week.</p>}
        </article>}

        {finance && <article className="card min-w-0 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-900 dark:text-white">Fee position</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">All invoices, with activity from the last 30 days</p></div><Wallet className="h-5 w-5 shrink-0 text-slate-400" /></div>
          <div className="mt-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/70"><p className="text-xs text-slate-500 dark:text-slate-400">Collected</p><p className="mt-1 break-words text-lg font-semibold">{formatMoney(finance.collected, school.currency)}</p></div>
            <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/70"><p className="text-xs text-slate-500 dark:text-slate-400">Outstanding</p><p className="mt-1 break-words text-lg font-semibold">{formatMoney(finance.outstanding, school.currency)}</p></div>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(collectionRate ?? 0, 100)}%` }} /></div>
          <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm"><span className="text-slate-500 dark:text-slate-400">Billed: {formatMoney(finance.billed, school.currency)}</span><span className="font-medium">{finance.open_invoices} open invoices</span></div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Last 30 days: {formatMoney(finance.collected_30_days, school.currency)} collected from {formatMoney(finance.billed_30_days, school.currency)} billed.</p>
        </article>}
      </section>}

      {(summary.academics || alerts.length > 0) && <section className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <article className="card min-w-0 p-4 sm:p-6">
          <div className="flex items-center gap-2"><CircleAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" /><h2 className="font-semibold text-slate-900 dark:text-white">Needs attention</h2></div>
          {alerts.length ? <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{alerts.map((alert) => <li key={alert.label}><Link to={alert.to} className="flex items-center justify-between gap-3 py-3 text-sm text-slate-700 hover:text-primary-700 dark:text-slate-200 dark:hover:text-primary-300"><span>{alert.label}</span><span aria-hidden="true" className="shrink-0">›</span></Link></li>)}</ul> : <p className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">No outstanding setup or record alerts.</p>}
        </article>

        {summary.academics && <article className="card min-w-0 p-4 sm:p-6">
          <div className="flex items-center gap-2"><BookOpenCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" /><h2 className="font-semibold text-slate-900 dark:text-white">Class results</h2></div>
          {summary.academics?.top_classes.length ? <div className="mt-4 space-y-4">{summary.academics.top_classes.map((item) => <div key={item.name} className="min-w-0"><div className="mb-1 flex items-center justify-between gap-3 text-sm"><span className="truncate font-medium">{item.name}</span><span className="shrink-0 text-slate-500 dark:text-slate-400">{item.average_percent}% · {item.marks_count} results</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(item.average_percent, 100)}%` }} /></div></div>)}</div> : summary.academics ? <EmptyState title="No exam results yet" hint="Class performance will appear after exam marks are entered." /> : <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Academic results are not available for this role.</p>}
        </article>}
      </section>}

      {summary.activity !== null && <section className="card mt-5 min-w-0 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-6"><Activity className="h-5 w-5 text-slate-500" /><h2 className="font-semibold text-slate-900 dark:text-white">Recent activity</h2></div>
        {summary.activity.length ? <ul className="divide-y divide-slate-100 dark:divide-slate-800">{summary.activity.map((item, index) => <li key={`${item.created_at}-${index}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm sm:px-6"><span className="min-w-0 truncate text-slate-700 dark:text-slate-200">{item.actor ? `${item.actor} ` : ''}{activityLabel(item.action, item.entity)}</span><time className="shrink-0 text-xs text-slate-500 dark:text-slate-400" dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time></li>)}</ul> : <p className="px-4 py-5 text-sm text-slate-500 sm:px-6">School changes and records will appear here.</p>}
      </section>}
    </div>
  );
}
