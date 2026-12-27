import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Search, ShieldAlert } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import type { PlatformAdmin, PlatformSchool } from '../../lib/models';
import { EmptyState, ErrorNote, Modal, PageHeader, Spinner, StatusBadge } from '../../components/ui';

const pageSize = 25;

function formatBytes(bytes: number | null) {
  if (bytes === null) return 'Unavailable';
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

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

export default function PlatformAdminSchools({ admin }: { admin: PlatformAdmin }) {
  const [schools, setSchools] = useState<PlatformSchool[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PlatformSchool | null>(null);
  const [pendingStatus, setPendingStatus] = useState<PlatformSchool | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSchools = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.platform.schools({ search, status, page, page_size: pageSize });
      setSchools(result.items);
      setTotal(result.total);
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load schools.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    void loadSchools();
  }, [loadSchools]);

  const openDetails = async (school: PlatformSchool) => {
    setSelected(school);
    try {
      setSelected(await api.platform.school(school.id));
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load school details.'));
    }
  };

  const changeStatus = async () => {
    if (!pendingStatus) return;
    const newStatus = pendingStatus.status === 'suspended' ? 'active' : 'suspended';
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.platform.setSchoolStatus(pendingStatus.id, newStatus);
      setNotice(result.changed
        ? `${result.school_name || 'School'} is now ${newStatus}.`
        : `School is already ${newStatus}.`);
      setPendingStatus(null);
      await loadSchools();
      if (selected?.id === pendingStatus.id) {
        setSelected(await api.platform.school(pendingStatus.id));
      }
    } catch (changeError) {
      setError(errorMessage(changeError, 'Could not update school access.'));
    } finally {
      setBusy(false);
    }
  };

  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <PageHeader title="Schools" subtitle="Review school accounts, access status, and tenant database footprint." />
      {error && <ErrorNote message={error} />}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</p>}

      <section className="card p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <label className="relative block w-full md:max-w-md">
            <span className="sr-only">Search school name, code, or owner email</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              type="search"
              placeholder="Search schools by name, code, or owner email"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span>Status</span>
            <select className="input w-auto min-w-36" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="all">All schools</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="provisioning">Provisioning</option>
            </select>
          </label>
        </div>
      </section>

      <section className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div>
        ) : schools.length === 0 ? (
          <EmptyState title="No schools found" hint="Try another search or choose a different status filter." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="table-head">School</th>
                    <th className="table-head">Owner email</th>
                    <th className="table-head">Plan</th>
                    <th className="table-head">Status</th>
                    <th className="table-head">Database</th>
                    <th className="table-head">Registered</th>
                    <th className="table-head text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {schools.map((school) => (
                    <tr key={school.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="table-cell">
                        <button type="button" className="text-left font-semibold text-primary-700 hover:underline dark:text-primary-300" onClick={() => void openDetails(school)}>
                          {school.school_name || 'School details pending'}
                        </button>
                        <p className="mt-1 text-xs text-slate-500">{school.country || 'Country not set'} · {school.school_code}</p>
                      </td>
                      <td className="table-cell">{school.owner_email || school.contact_email || '—'}</td>
                      <td className="table-cell capitalize">{school.plan || '—'}</td>
                      <td className="table-cell"><StatusBadge status={school.status} /></td>
                      <td className="table-cell">
                        <span className={`inline-flex items-center gap-1.5 ${school.database.available === false ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}`}>
                          <span className={`h-2 w-2 rounded-full ${school.database.available === true ? 'bg-emerald-500' : school.database.available === false ? 'bg-red-500' : 'bg-amber-500'}`} />
                          {school.database.available === null ? 'Pending' : school.database.available ? formatBytes(school.database.size_bytes) : 'Missing'}
                        </span>
                      </td>
                      <td className="table-cell whitespace-nowrap">{dateLabel(school.created_at)}</td>
                      <td className="table-cell">
                        <div className="flex justify-end gap-2">
                          <button type="button" className="btn-secondary px-3 py-2" onClick={() => void openDetails(school)} aria-label={`View ${school.school_name || school.school_code}`}>
                            <Eye className="h-4 w-4" />
                          </button>
                          {admin.role === 'super_admin' && school.status !== 'provisioning' && (
                            <button
                              type="button"
                              className={school.status === 'suspended' ? 'btn-secondary px-3 py-2' : 'btn-danger px-3 py-2'}
                              onClick={() => setPendingStatus(school)}
                            >
                              {school.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">Showing {firstItem}–{lastItem} of {total}</p>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secondary px-3 py-2" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-20 text-center text-sm text-slate-600 dark:text-slate-300">Page {page} of {pageCount}</span>
                <button type="button" className="btn-secondary px-3 py-2" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {selected && (
        <Modal open title="School details" onClose={() => setSelected(null)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Detail label="School name" value={selected.school_name || 'Not available'} />
            <Detail label="School code" value={selected.school_code} />
            <Detail label="Country" value={selected.country || 'Not set'} />
            <Detail label="Plan" value={selected.plan || 'Not available'} />
            <Detail label="Owner email" value={selected.owner_email || 'Not available'} />
            <Detail label="School contact email" value={selected.contact_email || 'Not provided'} />
            <Detail label="Registered" value={dateLabel(selected.created_at)} />
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Account status</p>
              <div className="mt-1"><StatusBadge status={selected.status} /></div>
            </div>
            <Detail label="Tenant database storage" value={formatBytes(selected.database.size_bytes)} />
            <Detail label="Tenant database" value={selected.database.available === null ? 'Provisioning' : selected.database.available ? 'Present and accepting connections' : 'Missing or unavailable'} />
          </div>
          {admin.role === 'support_admin' && (
            <p className="mt-5 rounded-lg bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Support access is read-only. Contact a super-admin to change this school’s access.
            </p>
          )}
        </Modal>
      )}

      {pendingStatus && (
        <Modal
          open
          title={pendingStatus.status === 'suspended' ? 'Reactivate school?' : 'Suspend school?'}
          onClose={() => !busy && setPendingStatus(null)}
        >
          <div className="flex gap-3 rounded-lg bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <p>
              {pendingStatus.status === 'suspended'
                ? `This restores sign-in access for ${pendingStatus.school_name || pendingStatus.school_code}.`
                : `This blocks school sign-ins for ${pendingStatus.school_name || pendingStatus.school_code}. Its tenant database and records will not be deleted.`}
            </p>
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setPendingStatus(null)}>Cancel</button>
            <button type="button" className={pendingStatus.status === 'suspended' ? 'btn-primary' : 'btn-danger'} disabled={busy} onClick={() => void changeStatus()}>
              {busy && <Spinner />}
              {pendingStatus.status === 'suspended' ? 'Reactivate school' : 'Suspend school'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm text-slate-900 dark:text-slate-100">{value}</p>
    </div>
  );
}
