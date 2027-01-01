import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, Building2, CheckCircle2, CircleAlert, CircleX, Database, RefreshCw, TrendingUp, Users } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import type { PlatformAdmin, PlatformOverview, PlatformSchool, PlatformSystemHealth } from '../../lib/models';
import { ErrorNote, PageHeader, Spinner, StatusBadge } from '../../components/ui';
import PlatformAdminPushAlerts from './PlatformAdminPushAlerts';

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${unit}`;
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'primary',
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: typeof Building2;
  tone?: 'primary' | 'green' | 'amber' | 'red';
}) {
  const tones = {
    primary: 'bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300',
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  };
  return (
    <article className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{value}</p>
        </div>
        <div className={`rounded-xl p-3 ${tones[tone]}`}><Icon className="h-5 w-5" /></div>
      </div>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{detail}</p>
    </article>
  );
}

export default function PlatformAdminOverview({ admin }: { admin: PlatformAdmin }) {
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [recentSchools, setRecentSchools] = useState<PlatformSchool[]>([]);
  const [health, setHealth] = useState<PlatformSystemHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.platform.overview(),
      api.platform.schools({ status: 'all', page: 1, page_size: 5 }),
    ])
      .then(([stats, schools]) => {
        if (!active) return;
        setOverview(stats);
        setRecentSchools(schools.items);
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError, 'Could not load platform overview.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshHealth = useCallback(async () => {
    if (admin.role !== 'super_admin') return;
    setCheckingHealth(true);
    setHealthError(null);
    try {
      setHealth(await api.platform.systemHealth());
    } catch (loadError) {
      setHealthError(errorMessage(loadError, 'System checks could not be completed.'));
    } finally {
      setCheckingHealth(false);
    }
  }, [admin.role]);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  if (loading) return <div className="flex justify-center py-24"><Spinner className="h-8 w-8 text-primary-600" /></div>;
  if (!overview) return <ErrorNote message={error ?? 'Platform overview is unavailable.'} />;

  const planTotal = overview.trial + overview.basic + overview.pro;
  const planPercent = (amount: number) => planTotal ? Math.round((amount / planTotal) * 100) : 0;
  const statCards = [
    { label: 'Total schools', value: overview.total, detail: `${overview.created_last_30_days} added in the last 30 days`, icon: Building2, tone: 'primary' as const },
    { label: 'Active schools', value: overview.active, detail: 'Can sign in and use the school app', icon: Activity, tone: 'green' as const },
    { label: 'Suspended', value: overview.suspended, detail: 'School access is currently blocked', icon: AlertTriangle, tone: overview.suspended ? 'amber' as const : 'primary' as const },
    { label: 'Database footprint', value: formatBytes(overview.total_storage_bytes), detail: `${overview.missing_databases} tenant databases missing or unavailable`, icon: Database, tone: overview.missing_databases ? 'red' as const : 'green' as const },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Platform overview" subtitle="School accounts, service status, and recent activity." />
      {error && <ErrorNote message={error} />}
      {admin.role === 'super_admin' && <PlatformAdminPushAlerts />}
      {admin.role === 'super_admin' && <section className="card overflow-hidden" aria-labelledby="system-health-title" aria-live="polite">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {health?.status === 'ok' ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : health?.status === 'error' ? <CircleX className="mt-0.5 h-5 w-5 shrink-0 text-red-600" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />}
            <div>
              <h2 id="system-health-title" className="font-semibold text-slate-900 dark:text-white">Service status</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {health ? health.status === 'ok' ? 'All required checks passed.' : health.status === 'error' ? 'Some services need attention.' : 'The core services are available, with optional setup remaining.' : 'Checking database, email, push, and file storage.'}
                {health && <span className="ml-1">Last checked {new Date(health.checked_at).toLocaleString()}.</span>}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary self-start sm:self-auto" onClick={() => void refreshHealth()} disabled={checkingHealth}>
              <RefreshCw className={`h-4 w-4 ${checkingHealth ? 'animate-spin' : ''}`} />Check services
            </button>
            <Link to="/platform/health" className="btn-secondary self-start sm:self-auto">Open health page</Link>
          </div>
        </div>
        {healthError ? <div className="p-5"><ErrorNote message={healthError} /></div> : health ? <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {health.checks.map((check) => {
            const Icon = check.status === 'ok' ? CheckCircle2 : check.status === 'error' ? CircleX : CircleAlert;
            const tone = check.status === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : check.status === 'error' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400';
            return <li key={check.id} className="flex items-start gap-3 px-5 py-3.5">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} />
              <div className="min-w-0"><p className="text-sm font-medium text-slate-800 dark:text-slate-100">{check.label}</p><p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{check.detail}</p></div>
            </li>;
          })}
        </ul> : <p className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400">{checkingHealth ? 'Checking system services…' : 'System checks have not run yet.'}</p>}
      </section>}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Platform metrics">
        {statCards.map((card) => <MetricCard key={card.label} {...card} />)}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <article className="card p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-white">School plans</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Distribution from registry metadata</p>
            </div>
            <TrendingUp className="h-5 w-5 text-primary-600" />
          </div>
          <div className="space-y-5">
            {([
              ['Trial', overview.trial, 'bg-sky-500'],
              ['Basic', overview.basic, 'bg-violet-500'],
              ['Pro', overview.pro, 'bg-primary-600'],
            ] as const).map(([label, amount, color]) => (
              <div key={label}>
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-200">{label}</span>
                  <span className="text-slate-500 dark:text-slate-400">{amount} ({planPercent(amount)}%)</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className={`h-full rounded-full ${color}`} style={{ width: `${planPercent(amount)}%` }} />
                </div>
              </div>
            ))}
          </div>
          {overview.provisioning > 0 && (
            <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {overview.provisioning} school{overview.provisioning === 1 ? '' : 's'} currently provisioning.
            </p>
          )}
        </article>

        <article className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-white">Recently registered</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Latest schools in the directory</p>
            </div>
            <Users className="h-5 w-5 text-slate-400" />
          </div>
          {recentSchools.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No schools registered yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentSchools.map((school) => (
                <li key={school.id} className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{school.school_name || 'School details pending'}</p>
                    <p className="mt-1 truncate text-xs text-slate-500">{school.country || 'Country not set'} · {school.school_code}</p>
                  </div>
                  <StatusBadge status={school.status} />
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>
      <p className="text-xs text-slate-400">
        Storage is read from PostgreSQL database sizes. School records remain isolated in their tenant databases.
      </p>
    </div>
  );
}
