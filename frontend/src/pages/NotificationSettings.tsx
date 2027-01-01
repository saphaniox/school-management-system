import { useCallback, useEffect, useState } from 'react';
import { Activity, Clock3, History, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { ErrorNote, PageHeader, Spinner } from '../components/ui';
import { useConfirm } from '../lib/useConfirm';

type AuditEntry = {
  id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  created_at: string;
  actor_name: string | null;
  actor_email: string | null;
};

const entityLabels: Record<string, string> = {
  students: 'student record',
  staff: 'staff record',
  classes: 'class',
  subjects: 'subject',
  academic_terms: 'academic term',
  attendance: 'attendance record',
  exams: 'exam',
  marks: 'exam result',
  fee_structures: 'fee item',
  invoices: 'invoice',
  payments: 'payment',
  announcements: 'announcement',
  admission_application: 'admission application',
  library_books: 'library book',
  library_loans: 'library loan',
  library_reservations: 'library reservation',
  school_events: 'calendar event',
  class_timetable_entries: 'timetable entry',
  student_portal_access: 'family portal access',
  student_message: 'family message',
  school: 'school settings',
};

const commonActions: Record<string, string> = {
  withdraw: 'Withdrew',
  review: 'Reviewed',
  enroll: 'Enrolled',
  attach_document: 'Added a document to',
  issue: 'Checked out',
  return: 'Returned',
  renew: 'Renewed',
  reserve: 'Reserved',
  cancel: 'Cancelled',
  send: 'Sent',
};

function humanize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function activityText(item: AuditEntry) {
  const entity = entityLabels[item.entity] ?? humanize(item.entity);
  if (item.action === 'create') return `Created ${entity}`;
  if (item.action === 'update') return `Edited ${entity}`;
  if (item.action === 'delete') return `Deleted ${entity}`;
  if (item.action === 'graduate_batch') return 'Graduated a group of students';
  if (item.action === 'promote_batch') return 'Promoted a group of students';
  if (item.action === 'link_portal_account') return 'Linked a family portal account';
  if (item.action === 'invite_portal_account') return 'Sent a family portal invitation';
  if (item.action === 'accept_portal_invitation') return 'Family portal invitation accepted';
  if (item.action === 'fine_payment') return 'Recorded a library fine payment';
  const action = commonActions[item.action] ?? humanize(item.action);
  return `${action} ${entity}`;
}

function ActivityIcon({ action }: { action: string }) {
  const Icon = action === 'create' ? Plus : action === 'update' ? Pencil : action === 'delete' ? Trash2 : Activity;
  const color = action === 'delete'
    ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
    : action === 'create'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : 'bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300';
  return <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${color}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>;
}

export default function NotificationSettings() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const { confirm, dialog } = useConfirm();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.schoolData.audit(page);
      setItems(result.items);
      setTotal(result.total);
    } catch (cause) {
      setError(errorMessage(cause, 'School activity could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [page]);

  const clearUpdates = async () => {
    if (!total || clearing) return;
    const accepted = await confirm({
      title: 'Clear school updates?',
      message: 'This permanently removes the current school update history. New updates will continue to appear.',
      confirmLabel: 'Clear updates',
    });
    if (!accepted) return;

    setClearing(true);
    setError(null);
    try {
      await api.schoolData.clearAudit();
      setItems([]);
      setTotal(0);
      setPage(1);
      window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'success', message: 'School updates cleared.' } }));
    } catch (cause) {
      setError(errorMessage(cause, 'School updates could not be cleared.'));
    } finally {
      setClearing(false);
    }
  };

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 45_000);
    return () => window.clearInterval(interval);
  }, [load]);

  const pageCount = Math.max(1, Math.ceil(total / 50));
  return <div className="mx-auto w-full max-w-5xl space-y-5">
    {dialog}
    <PageHeader title="Updates" subtitle="See what’s been added, changed, or completed across your school." />
    {error && <ErrorNote message={error} />}
    <section className="card overflow-hidden" aria-labelledby="activity-feed-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-800 dark:bg-primary-950 dark:text-primary-200"><History className="h-5 w-5" aria-hidden="true" /></span>
          <div><h2 id="activity-feed-title" className="font-semibold text-slate-900 dark:text-white">Recent updates</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{total} {total === 1 ? 'update' : 'updates'}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {total > 0 && <button type="button" className="btn-danger" disabled={loading || clearing} onClick={() => void clearUpdates()}><Trash2 className="h-4 w-4" />{clearing ? 'Clearing…' : 'Clear updates'}</button>}
          <button type="button" className="btn-secondary" disabled={loading || clearing} onClick={() => void load()}><RefreshCw className="h-4 w-4" />Refresh</button>
        </div>
      </div>
      {loading ? <div className="flex justify-center p-10"><Spinner className="h-6 w-6" /></div> : items.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((item) => <article key={item.id} className="flex min-w-0 items-start gap-3 px-5 py-4 sm:gap-4 sm:px-6">
          <ActivityIcon action={item.action} />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold text-slate-900 dark:text-white">{activityText(item)}</p>
            <p className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300">{item.actor_name || item.actor_email || 'Former user'}</p>
          </div>
          <time className="flex shrink-0 items-center gap-1.5 text-right text-xs text-slate-500 dark:text-slate-400" dateTime={item.created_at}>
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{new Date(item.created_at).toLocaleString()}</span>
          </time>
        </article>)}
      </div> : <div className="px-5 py-12 text-center sm:px-6">
        <Activity className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">You’re all caught up</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">New records and changes will appear here.</p>
      </div>}
      {pageCount > 1 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-sm dark:border-slate-800 sm:px-6">
        <span className="text-slate-500 dark:text-slate-400">Page {page} of {pageCount}</span>
        <div className="flex gap-2"><button className="btn-secondary" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button><button className="btn-secondary" disabled={page >= pageCount || loading} onClick={() => setPage((current) => current + 1)}>Next</button></div>
      </div>}
    </section>
  </div>;
}
