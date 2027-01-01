import { useEffect, useState } from 'react';
import { AlertTriangle, Database, Download, Upload } from 'lucide-react';
import { ErrorNote, PageHeader, Spinner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';

type RestoreMode = 'replace' | 'merge';
type RestoreState = 'queued' | 'processing' | 'completed' | 'failed';

interface BackupInfo {
  restore_enabled: boolean;
  latest_backup_at: string | null;
  latest_backup_available: boolean;
}

interface RestoreJob {
  id: string;
  token: string;
  mode: RestoreMode;
  state: RestoreState;
  message?: string;
}

function formattedDate(value: string | null) {
  if (!value) return 'Unavailable';
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(date);
}

export default function PlatformBackups() {
  const [backupInfo, setBackupInfo] = useState<BackupInfo | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<RestoreMode>('replace');
  const [confirmation, setConfirmation] = useState('');
  const [job, setJob] = useState<RestoreJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jobId = job?.id;
  const statusToken = job?.token;
  const jobState = job?.state;

  useEffect(() => {
    let active = true;
    api.platform.backupInfo()
      .then((result) => {
        if (active) setBackupInfo(result);
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError, 'Could not load backup status.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!jobId || !statusToken || !jobState || !['queued', 'processing'].includes(jobState)) return;
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const status = await api.platform.backupRestoreStatus(jobId, statusToken);
        if (!active) return;
        setJob((current) => current ? { ...current, state: status.state, message: status.message } : current);
        if (status.state === 'queued' || status.state === 'processing') {
          timer = window.setTimeout(() => void poll(), 3000);
        }
      } catch (pollError: unknown) {
        if (!active) return;
        setError(errorMessage(pollError, 'Could not check the restore status.'));
        timer = window.setTimeout(() => void poll(), 5000);
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [jobId, jobState, statusToken]);

  const downloadBackup = async () => {
    setDownloading(true);
    setError(null);
    try {
      const { blob, filename } = await api.platform.downloadLatestBackup();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError: unknown) {
      setError(errorMessage(downloadError, 'Could not download the full backup.'));
    } finally {
      setDownloading(false);
    }
  };

  const startRestore = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedFile || confirmation !== 'RESTORE') return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.platform.startBackupRestore(selectedFile, mode);
      setJob({ id: result.job_id, token: result.status_token, mode, state: result.state });
      setSelectedFile(null);
      setConfirmation('');
      const input = document.getElementById('backup-archive') as HTMLInputElement | null;
      if (input) input.value = '';
    } catch (submitError: unknown) {
      setError(errorMessage(submitError, 'Could not upload the backup for restoration.'));
    } finally {
      setSubmitting(false);
    }
  };

  const jobInProgress = job !== null && (job.state === 'queued' || job.state === 'processing');
  const restoreDisabled = loading || !backupInfo?.restore_enabled || submitting || jobInProgress;

  return (
    <div className="space-y-6">
      <PageHeader title="System backups" subtitle="Download and restore full-system backups. Available to super-admins only." />
      {error && <ErrorNote message={error} />}

      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Database className="mt-1 h-5 w-5 shrink-0 text-primary-600" />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-slate-900 dark:text-white">Latest full-system backup</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Includes the platform registry, all active and suspended school databases, and private uploads.
            </p>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              Completed: {loading ? 'Checking…' : formattedDate(backupInfo?.latest_backup_at ?? null)}
            </p>
            <button
              type="button"
              className="btn-primary mt-4"
              disabled={loading || downloading || !backupInfo?.latest_backup_available}
              onClick={() => void downloadBackup()}
            >
              {downloading ? <Spinner /> : <Download className="h-4 w-4" />}
              Download full backup
            </button>
            {!loading && !backupInfo?.latest_backup_available && (
              <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">No completed full-system backup is available yet.</p>
            )}
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-white">Restore from a full backup</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
              Restores run in maintenance mode. Use only a Sapsms full backup downloaded from this page; School Data CSV and JSON exports are not restorable system backups.
            </p>
          </div>
        </div>

        {backupInfo && !backupInfo.restore_enabled ? (
          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            In-app restore is not configured for this deployment. Configure the isolated restore worker and its database restore credentials before enabling it.
          </div>
        ) : (
          <form className="mt-5 space-y-5" onSubmit={(event) => void startRestore(event)}>
            <fieldset disabled={restoreDisabled} className="space-y-4 disabled:opacity-70">
              <legend className="text-sm font-semibold text-slate-800 dark:text-slate-200">Choose how to apply the backup</legend>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
                <input type="radio" name="restore-mode" className="mt-1 accent-primary-600" checked={mode === 'replace'} onChange={() => { setMode('replace'); setConfirmation(''); }} />
                <span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">Replace current system</span>
                  <span className="mt-1 block text-sm leading-5 text-slate-600 dark:text-slate-400">Replace the registry, school databases, platform accounts, and uploaded files with the backup. Changes made after the backup will be lost.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
                <input type="radio" name="restore-mode" className="mt-1 accent-primary-600" checked={mode === 'merge'} onChange={() => { setMode('merge'); setConfirmation(''); }} />
                <span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">Merge backed-up schools</span>
                  <span className="mt-1 block text-sm leading-5 text-slate-600 dark:text-slate-400">Restore each school in the backup using its backed-up data, add schools missing from the current registry, and preserve current-only schools and platform administrator settings. Matching school codes or database names that conflict are rejected before restore.</span>
                </span>
              </label>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Full backup archive (.tar.gz)
                <input
                  id="backup-archive"
                  className="input mt-1.5"
                  type="file"
                  accept=".tar.gz,application/gzip"
                  onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                  required
                />
              </label>
              <label className="block max-w-sm text-sm font-medium text-slate-700 dark:text-slate-300">
                Type RESTORE to confirm
                <input className="input mt-1.5" autoComplete="off" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              </label>
              <button type="submit" className="btn-primary" disabled={!selectedFile || confirmation !== 'RESTORE' || submitting}>
                {submitting ? <Spinner /> : <Upload className="h-4 w-4" />}
                {submitting ? 'Uploading backup…' : 'Upload and restore'}
              </button>
            </fieldset>
          </form>
        )}

        {job && (
          <div className={`mt-5 rounded-lg border p-4 ${
            job.state === 'failed'
              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200'
              : job.state === 'completed'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-primary-200 bg-primary-50 text-primary-900 dark:border-primary-900 dark:bg-primary-950/30 dark:text-primary-200'
          }`}>
            <p className="font-semibold">
              {job.state === 'queued' && 'Restore queued'}
              {job.state === 'processing' && 'Restore in progress'}
              {job.state === 'completed' && 'Restore completed'}
              {job.state === 'failed' && 'Restore stopped'}
            </p>
            <p className="mt-1 text-sm leading-5">{job.message ?? 'The worker is verifying the uploaded backup. Keep this page open for status updates.'}</p>
            {jobInProgress && <div className="mt-3 flex items-center gap-2 text-sm"><Spinner />The service is temporarily in maintenance.</div>}
          </div>
        )}
      </section>
    </div>
  );
}
