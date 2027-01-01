import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { PageHeader, ErrorNote, Spinner } from '../components/ui';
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

export default function SchoolData() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'zip' | 'json' | null>(null);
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
  useEffect(() => { void load(); }, [load]);

  const downloadExport = async (format: 'zip' | 'json') => {
    setExporting(format);
    setError(null);
    try {
      const blob = await api.schoolData.exportData(format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sapsms-school-export-${new Date().toISOString().slice(0, 10)}.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(errorMessage(cause, 'The school data export could not be downloaded.'));
    } finally {
      setExporting(null);
    }
  };

  const clearHistory = async () => {
    if (!total || clearing) return;
    const accepted = await confirm({
      title: 'Clear activity history?',
      message: 'This permanently deletes the school activity history, but does not delete school records. New activity will continue to be recorded.',
      confirmLabel: 'Clear activity',
    });
    if (!accepted) return;
    setClearing(true);
    setError(null);
    try {
      await api.schoolData.clearAudit();
      setItems([]);
      setTotal(0);
      setPage(1);
    } catch (cause) {
      setError(errorMessage(cause, 'School activity history could not be cleared.'));
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      {dialog}
      <PageHeader title="School data" subtitle="Download a copy of school records and review recent account activity." />
      {error && <ErrorNote message={error} />}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Data export</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">The table bundle contains a separate CSV file for each student, staff, academic, finance, account, and activity table, ready to open in a spreadsheet app. A complete JSON backup is also available. Store downloaded files securely because they contain personal information.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => void downloadExport('zip')} disabled={exporting !== null} className="btn-primary inline-flex items-center gap-2">
            {exporting === 'zip' ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            {exporting === 'zip' ? 'Preparing table bundle…' : 'Download table bundle (.zip)'}
          </button>
          <button type="button" onClick={() => void downloadExport('json')} disabled={exporting !== null} className="btn-secondary inline-flex items-center gap-2">
            {exporting === 'json' ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            {exporting === 'json' ? 'Preparing backup…' : 'Download JSON backup'}
          </button>
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-base font-semibold text-slate-900 dark:text-white">Recent activity</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{total} recorded events</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Activity older than 90 days is deleted automatically.</p></div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className="btn-secondary inline-flex items-center gap-2"><RefreshCw className="h-4 w-4" />Refresh</button>
            <button type="button" onClick={() => void clearHistory()} disabled={!total || clearing} className="btn-danger inline-flex items-center gap-2"><Trash2 className="h-4 w-4" />{clearing ? 'Clearing…' : 'Clear activity'}</button>
          </div>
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
