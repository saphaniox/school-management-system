import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, CircleX, RefreshCw } from 'lucide-react';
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

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setReport(await api.platform.systemHealth()); }
    catch (cause) { setError(errorMessage(cause, 'System checks could not be loaded.')); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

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
