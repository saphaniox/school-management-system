import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { PageHeader, ErrorNote, Spinner } from '../components/ui';

type AuditEntry = {
  id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  created_at: string;
  actor_name: string | null;
  actor_email: string | null;
};

export default function SchoolData() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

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
  useEffect(() => { void load(); }, [load]);

  const downloadExport = async () => {
    setExporting(true);
    setError(null);
    try {
      const blob = await api.schoolData.exportData();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `saptech-school-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(errorMessage(cause, 'The school data export could not be downloaded.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="School data" subtitle="Download a copy of school records and review recent account activity." />
      {error && <ErrorNote message={error} />}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Data export</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">The export contains student, staff, academic, finance, account, and activity records in JSON format. Store downloaded files securely because they contain personal information.</p>
        <button type="button" onClick={() => void downloadExport()} disabled={exporting} className="btn-primary mt-4 inline-flex items-center gap-2">
          {exporting ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />}
          {exporting ? 'Preparing export…' : 'Download school data'}
        </button>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-5 dark:border-slate-800">
          <div><h2 className="text-base font-semibold text-slate-900 dark:text-white">Recent activity</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{total} recorded events</p></div>
          <button type="button" onClick={() => void load()} disabled={loading} className="btn-secondary inline-flex items-center gap-2"><RefreshCw className="h-4 w-4" />Refresh</button>
        </div>
        {loading ? <div className="flex justify-center p-10"><Spinner className="h-6 w-6" /></div> : items.length === 0 ? <p className="p-6 text-sm text-slate-500">No activity has been recorded yet.</p> : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => <article key={item.id} className="grid gap-1 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div><p className="text-sm font-medium text-slate-900 dark:text-white">{item.action.replace(/_/g, ' ')} · {item.entity.replace(/_/g, ' ')}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.actor_name || item.actor_email || 'Former user'}{item.entity_id ? ` · Record ${item.entity_id}` : ''}</p></div>
              <time className="text-xs text-slate-500 dark:text-slate-400" dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
            </article>)}
          </div>
        )}
        {total > 50 && <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm dark:border-slate-800"><span className="text-slate-500">Page {page} of {Math.ceil(total / 50)}</span><div className="flex gap-2"><button className="btn-secondary" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-secondary" disabled={page >= Math.ceil(total / 50) || loading} onClick={() => setPage(page + 1)}>Next</button></div></div>}
      </section>
    </div>
  );
}
