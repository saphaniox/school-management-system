import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, CircleX, RefreshCw, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../../lib/api';
import type { PlatformSystemHealth as HealthReport } from '../../lib/models';
import { ErrorNote, PageHeader, Spinner } from '../../components/ui';

function nextStep(checkId: string) {
  if (checkId.includes('email')) return { label: 'Email delivery settings', to: '/platform/email' };
  if (checkId === 'web-push') return { label: 'Web push settings', to: '/platform/push' };
  if (checkId === 'school-databases' || checkId === 'tenant-runtime-connections') return { label: 'School accounts', to: '/platform/schools' };
  if (checkId === 'backups' || checkId === 'storage' || checkId === 'malware-scanner') return { label: 'Deployment help', to: '/help' };
  return null;
}

export default function PlatformSystemHealth() {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanningEnabled, setScanningEnabled] = useState(true);
  const [scanningBusy, setScanningBusy] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [scanNotice, setScanNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [health, scanning] = await Promise.all([
        api.platform.systemHealth(),
        api.platform.uploadScanningSettings(),
      ]);
      setReport(health);
      setScanningEnabled(scanning.enabled);
    }
    catch (cause) { setError(errorMessage(cause, 'System checks could not be loaded.')); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const updateScanning = async (enabled: boolean) => {
    setScanningBusy(true);
    setError(null);
    setScanNotice('');
    try {
      const setting = await api.platform.updateUploadScanningSettings(enabled);
      setScanningEnabled(setting.enabled);
      setConfirmDisable(false);
      setScanNotice(enabled ? 'Malware scanning is enabled.' : 'Malware scanning is disabled. Uploads are being accepted without a scan.');
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause, 'Upload scanning settings could not be changed.'));
    } finally {
      setScanningBusy(false);
    }
  };

  const overall = report?.status === 'ok'
    ? { label: 'All checks passed', icon: CheckCircle2, tone: 'text-emerald-700 dark:text-emerald-300', box: 'bg-emerald-50 dark:bg-emerald-950/40' }
    : report?.status === 'error'
      ? { label: 'Action needed', icon: CircleX, tone: 'text-red-700 dark:text-red-300', box: 'bg-red-50 dark:bg-red-950/40' }
      : { label: report ? 'Some checks need attention' : 'Checking services', icon: report ? AlertTriangle : Activity, tone: 'text-amber-700 dark:text-amber-300', box: 'bg-amber-50 dark:bg-amber-950/40' };
  const OverallIcon = overall.icon;

  return <div className="space-y-5">
    <PageHeader title="System health" subtitle="Check the services that keep school accounts running." />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-500 dark:text-slate-400">{report ? `Last checked ${new Date(report.checked_at).toLocaleString()}` : 'Checks run against the live server.'}</p>
      <button type="button" className="btn-secondary" disabled={loading} onClick={() => void refresh()}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Check again</button>
    </div>
    {error && <ErrorNote message={error} />}
    {report && <section className={`card flex items-start gap-3 p-5 ${overall.box}`} aria-live="polite">
      <OverallIcon className={`mt-0.5 h-5 w-5 shrink-0 ${overall.tone}`} />
      <div><h2 className={`font-semibold ${overall.tone}`}>{overall.label}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{report.checks.filter((check) => check.status !== 'ok').length} of {report.checks.length} checks need attention.</p></div>
    </section>}
    <section className={`card p-5 sm:p-6 ${scanningEnabled ? '' : 'border-amber-300 dark:border-amber-800'}`} aria-labelledby="upload-scanning-heading">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          {scanningEnabled ? <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />}
          <div>
            <h2 id="upload-scanning-heading" className="font-semibold text-slate-900 dark:text-white">Upload malware scanning</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{scanningEnabled ? 'Files are checked by ClamAV before they are stored.' : 'Scanning is off. New files are accepted without malware checks.'}</p>
            {scanNotice && <p role="status" className="mt-2 text-sm text-slate-700 dark:text-slate-300">{scanNotice}</p>}
          </div>
        </div>
        {scanningEnabled
          ? <button type="button" className="btn-secondary shrink-0" onClick={() => setConfirmDisable((value) => !value)} disabled={scanningBusy}>Disable scanning</button>
          : <button type="button" className="btn-primary shrink-0" onClick={() => void updateScanning(true)} disabled={scanningBusy}>{scanningBusy && <Spinner />}Enable scanning</button>}
      </div>
      {confirmDisable && scanningEnabled && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/30">
        <p className="text-sm font-semibold text-red-900 dark:text-red-200">Files may contain malware if scanning is disabled.</p>
        <p className="mt-1 text-sm leading-6 text-red-800 dark:text-red-300">Uploaded files will still be type-checked and images normalized, but ClamAV will not inspect them. This affects every school.</p>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => setConfirmDisable(false)} disabled={scanningBusy}>Keep scanning on</button>
          <button type="button" className="btn-danger" onClick={() => void updateScanning(false)} disabled={scanningBusy}>{scanningBusy && <Spinner />}Confirm disable scanning</button>
        </div>
      </div>}
    </section>
    <section className="card overflow-hidden" aria-label="Service checks">
      {loading && !report ? <div className="flex justify-center py-16"><Spinner className="h-7 w-7" /></div> : report?.checks.length ? <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {report.checks.map((check) => {
          const Icon = check.status === 'ok' ? CheckCircle2 : check.status === 'error' ? CircleX : AlertTriangle;
          const tone = check.status === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : check.status === 'error' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400';
          const action = check.status === 'ok' ? null : nextStep(check.id);
          return <li key={check.id} className="flex items-start gap-3 p-5 sm:gap-4">
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone}`} />
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="font-medium text-slate-900 dark:text-white">{check.label}</h3><span className={`text-xs font-medium ${tone}`}>{check.status === 'ok' ? 'Working' : check.status === 'error' ? 'Needs attention' : 'Optional'}</span></div><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{check.detail}</p>{action && <Link className="mt-2 inline-flex text-sm font-medium text-primary-700 hover:underline dark:text-primary-300" to={action.to}>{action.label}</Link>}</div>
          </li>;
        })}
      </ul> : !error && <p className="p-5 text-sm text-slate-500">No health results are available.</p>}
    </section>
  </div>;
}
