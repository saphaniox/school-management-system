import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpenCheck, CircleDollarSign, History, UserRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import type { StudentLifecycleEvent, StudentLifecycleSummary } from '../lib/models';
import { ErrorNote, PageHeader, Spinner, StatusBadge } from '../components/ui';

function eventTitle(event: StudentLifecycleEvent) {
  if (event.title) return event.title;
  if (event.event_type === 'admitted') return 'Student admitted';
  if (event.event_type === 'class_changed') return event.to_class_name ? `Class assignment changed to ${event.to_class_name}` : 'Class assignment closed';
  if (event.event_type === 'status_changed') return `Student status changed${event.to_status ? ` to ${event.to_status}` : ''}`;
  return 'Student record updated';
}

export default function StudentLifecycle() {
  const { id = '' } = useParams();
  const [record, setRecord] = useState<StudentLifecycleSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    api.list.studentLifecycle(id).then((result) => { if (active) setRecord(result); })
      .catch((loadError: unknown) => { if (active) setError(errorMessage(loadError, 'Could not load the student history.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  return <div><Link to="/students" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary-800 hover:underline dark:text-primary-300"><ArrowLeft className="h-4 w-4" />Back to students</Link>
    {loading ? <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div> : error ? <ErrorNote message={error} /> : record && <>
      <PageHeader title={`${record.student.first_name} ${record.student.last_name}`} subtitle="Student record and activity history from admission onward." action={<StatusBadge status={record.student.status} />} />
      <section className="card mb-5 grid gap-4 p-5 sm:grid-cols-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Admission number</p><p className="mt-1 text-sm font-medium">{record.student.admission_no ?? 'Not assigned'}</p></div><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current class</p><p className="mt-1 text-sm font-medium">{record.student.class_name ?? 'No class assigned'}</p></div><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">School registration</p><p className="mt-1 text-sm font-medium">{new Date(record.student.created_at).toLocaleDateString()}</p></div></section>
      <section className="card overflow-hidden"><div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h2 className="font-semibold text-slate-900 dark:text-white">Student history</h2><p className="mt-1 text-sm text-slate-500">Admission, class and status changes, attendance, results, fee statements, and payments.</p></div>{record.events.length ? <ol className="divide-y divide-slate-100 dark:divide-slate-800">{record.events.map((event) => { const Icon = event.event_type === 'result' ? BookOpenCheck : event.event_type === 'fee' || event.event_type === 'payment' ? CircleDollarSign : event.event_type === 'attendance' ? UserRound : History; return <li key={`${event.event_type}-${event.id}`} className="flex gap-3 px-5 py-4"><div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Icon className="h-4 w-4" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900 dark:text-white">{eventTitle(event)}</h3><time className="shrink-0 text-xs text-slate-500" dateTime={event.effective_date}>{new Date(`${event.effective_date.slice(0, 10)}T12:00:00`).toLocaleDateString()}</time></div>{event.details && <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-400">{event.details}</p>}{event.from_class_name && event.to_class_name && event.from_class_name !== event.to_class_name && <p className="mt-1 text-xs text-slate-500">Moved from {event.from_class_name}.</p>}{event.recorded_by_name && <p className="mt-1 text-xs text-slate-400">Recorded by {event.recorded_by_name}</p>}</div></li>; })}</ol> : <p className="p-6 text-sm text-slate-500">No history is available for this student.</p>}</section>
    </>}
  </div>;
}
