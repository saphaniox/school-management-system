import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import type { PlatformAuditEvent } from '../../lib/models';
import { EmptyState, ErrorNote, PageHeader, Spinner } from '../../components/ui';

const pageSize = 25;

function dateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export default function PlatformAdminAudit() {
  const [events, setEvents] = useState<PlatformAuditEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.platform.audit({ page, page_size: pageSize })
      .then((result) => {
        if (!active) return;
        setEvents(result.items);
        setTotal(result.total);
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError, 'Could not load the platform audit log.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <PageHeader title="Platform audit log" subtitle="Review administrative sign-ins and management actions." />
      {error && <ErrorNote message={error} />}
      <section className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div>
        ) : events.length === 0 ? (
          <EmptyState title="No audit events yet" hint="Platform administrator activity will appear here." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="table-head">When</th>
                    <th className="table-head">Administrator</th>
                    <th className="table-head">Action</th>
                    <th className="table-head">Target</th>
                    <th className="table-head">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {events.map((event) => (
                    <tr key={event.id} className="align-top">
                      <td className="table-cell whitespace-nowrap">
                        <span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-slate-400" />{dateTime(event.created_at)}</span>
                      </td>
                      <td className="table-cell">{event.actor_email}</td>
                      <td className="table-cell font-medium text-slate-800 dark:text-slate-100">{event.action.replace(/\./g, ' ')}</td>
                      <td className="table-cell">
                        <span className="capitalize">{event.target_type.replace(/_/g, ' ')}</span>
                        {event.target_id && <p className="mt-1 max-w-48 truncate font-mono text-xs text-slate-400">{event.target_id}</p>}
                      </td>
                      <td className="table-cell">
                        {Object.keys(event.details).length
                          ? <pre className="max-w-sm whitespace-pre-wrap break-words text-xs text-slate-500">{JSON.stringify(event.details, null, 2)}</pre>
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              <p className="text-sm text-slate-500">{total} recorded event{total === 1 ? '' : 's'}</p>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secondary px-3 py-2" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}><ChevronLeft className="h-4 w-4" /></button>
                <span className="text-sm text-slate-600 dark:text-slate-300">Page {page} of {pageCount}</span>
                <button type="button" className="btn-secondary px-3 py-2" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
