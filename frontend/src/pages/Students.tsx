import { useEffect, useRef, useState } from 'react';
import { Plus, Search, Users, Pencil, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { SchoolClass, Student } from '../lib/models';
import { useAuth } from '../lib/auth';
import { PageHeader, Spinner, ErrorNote, EmptyState, Modal, Field, StatusBadge } from '../components/ui';
import { useConfirm } from '../lib/useConfirm';
import { translateCurrent } from '../lib/translations';

const emptyForm = {
  first_name: '',
  last_name: '',
  gender: '' as '' | Exclude<Student['gender'], null>,
  date_of_birth: '',
  class_id: '',
  admission_no: '',
  guardian_name: '',
  guardian_phone: '',
  guardian_email: '',
  address: '',
  status: 'active' as Student['status'],
};
const pageSize = 50;

export default function Students() {
  const { school, profile } = useAuth();
  const schoolId = school?.id;
  const { confirm, dialog } = useConfirm();
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const requestVersion = useRef(0);

  const canEdit = profile?.role !== 'teacher' && profile?.role !== 'parent' && profile?.role !== 'student';
  const canDelete = profile?.role === 'school_owner' || profile?.role === 'school_admin';

  const load = async () => {
    if (!schoolId) return;
    const version = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const result = await api.list.studentsPage({
        page,
        limit: pageSize,
        sort: 'created_at',
        direction: 'desc',
        ...(classFilter ? { class_id: classFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      if (requestVersion.current === version) {
        setStudents(result.items);
        setTotal(result.total);
      }
    } catch (err) {
      if (requestVersion.current === version) setError(errorMessage(err, 'Could not load students.'));
    } finally {
      if (requestVersion.current === version) setLoading(false);
    }
  };

  useEffect(() => {
    if (!schoolId) return;
    let active = true;
    api.list.classes()
      .then((result) => {
        if (active) setClasses(result);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err, 'Could not load classes.'));
      });
    return () => {
      active = false;
    };
  }, [schoolId]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), search ? 250 : 0);
    return () => {
      clearTimeout(timer);
      requestVersion.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, page, search, classFilter]);

  const className = (id: string | null) => classes.find((c) => c.id === id)?.name ?? '—';

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setForm({
      first_name: s.first_name,
      last_name: s.last_name,
      gender: s.gender ?? '',
      date_of_birth: s.date_of_birth ?? '',
      class_id: s.class_id ?? '',
      admission_no: s.admission_no ?? '',
      guardian_name: s.guardian_name ?? '',
      guardian_phone: s.guardian_phone ?? '',
      guardian_email: s.guardian_email ?? '',
      address: s.address ?? '',
      status: s.status,
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    const payload = {
      first_name: form.first_name,
      last_name: form.last_name,
      gender: form.gender || null,
      date_of_birth: form.date_of_birth || null,
      class_id: form.class_id || null,
      admission_no: form.admission_no || null,
      guardian_name: form.guardian_name || null,
      guardian_phone: form.guardian_phone || null,
      guardian_email: form.guardian_email || null,
      address: form.address || null,
      status: form.status,
    };
    try {
      if (editing) await api.update.student(editing.id, payload);
      else await api.create.student(payload);
      setModalOpen(false);
      if (!editing && page !== 1) setPage(1);
      else void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not save student.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s: Student) => {
    if (!(await confirm({
      title: 'Remove student?',
      message: `Remove ${s.first_name} ${s.last_name} from the register? Their attendance, marks and fee records will also be removed.`,
      confirmLabel: 'Remove',
    }))) return;
    try {
      await api.remove('students', s.id);
      if (students.length === 1 && page > 1) setPage((current) => current - 1);
      else void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not remove student.'));
    }
  };

  return (
    <div>
      {dialog}
      <PageHeader
        title="Students"
        subtitle={`${total} student(s)`}
        action={
          canEdit ? (
            <button onClick={openAdd} className="btn-primary">
              <Plus className="h-4 w-4" /> {translateCurrent("Add student")}
            </button>
          ) : undefined
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} /></div>}

      <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder={translateCurrent("Search by name or admission number...")}
            aria-label={translateCurrent("Search students by name or admission number")}
            maxLength={120}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className="input sm:w-56"
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{translateCurrent("All classes")}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8 text-primary-600" />
        </div>
      ) : students.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Users className="h-12 w-12" />}
            title={translateCurrent("No students found")}
            hint={total === 0 && !search && !classFilter ? 'Add your first student to get started.' : 'Try changing your search or class filter.'}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-800/60">
                <tr>
                  <th className="table-head">{translateCurrent("Student")}</th>
                  <th className="table-head">{translateCurrent("Admission no.")}</th>
                  <th className="table-head">{translateCurrent("Class")}</th>
                  <th className="table-head">{translateCurrent("Guardian")}</th>
                  <th className="table-head">{translateCurrent("Status")}</th>
                  {canEdit && <th className="table-head text-right">{translateCurrent("Actions")}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="table-cell">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                          {s.first_name[0]}
                          {s.last_name[0]}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">
                            {s.first_name} {s.last_name}
                          </p>
                          <p className="text-xs text-slate-400 capitalize">{s.gender ?? ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">{s.admission_no ?? '—'}</td>
                    <td className="table-cell">{className(s.class_id)}</td>
                    <td className="table-cell">
                      <p>{s.guardian_name ?? '—'}</p>
                      {s.guardian_phone && <p className="text-xs text-slate-400">{s.guardian_phone}</p>}
                    </td>
                    <td className="table-cell">
                      <StatusBadge status={s.status} />
                    </td>
                    {canEdit && (
                      <td className="table-cell text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => openEdit(s)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                            aria-label={translateCurrent("Edit student")}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button
                              onClick={() => void remove(s)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                              aria-label={translateCurrent("Delete student")}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 dark:border-slate-800">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
            </span>
            <div className="flex gap-2">
              <button
                className="btn-secondary"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page === 1 || loading}
                aria-label={translateCurrent("Previous page")}
              >
                {translateCurrent("Previous")}
              </button>
              <button
                className="btn-secondary"
                onClick={() => setPage((current) => current + 1)}
                disabled={page * pageSize >= total || loading}
                aria-label={translateCurrent("Next page")}
              >
                {translateCurrent("Next")}
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit student' : 'Add student'} onClose={() => setModalOpen(false)}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label={translateCurrent("First name")}>
              <input
                className="input"
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                required
              />
            </Field>
            <Field label={translateCurrent("Last name")}>
              <input
                className="input"
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                required
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={translateCurrent("Gender")}>
              <select
                className="input"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as '' | Exclude<Student['gender'], null> })}
              >
                <option value="">{translateCurrent("Select...")}</option>
                <option value="male">{translateCurrent("Male")}</option>
                <option value="female">{translateCurrent("Female")}</option>
                <option value="other">{translateCurrent("Other")}</option>
              </select>
            </Field>
            <Field label={translateCurrent("Date of birth")}>
              <input
                type="date"
                className="input"
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={translateCurrent("Class")}>
              <select
                className="input"
                value={form.class_id}
                onChange={(e) => setForm({ ...form, class_id: e.target.value })}
              >
                <option value="">Unassigned</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={translateCurrent("Admission number")}>
              <input
                className="input"
                value={form.admission_no}
                onChange={(e) => setForm({ ...form, admission_no: e.target.value })}
                placeholder="e.g. ADM-0001"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={translateCurrent("Guardian name")}>
              <input
                className="input"
                value={form.guardian_name}
                onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
              />
            </Field>
            <Field label={translateCurrent("Guardian phone")}>
              <input
                className="input"
                type="tel"
                autoComplete="tel"
                value={form.guardian_phone}
                onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })}
                placeholder="+256 700 000 000"
              />
            </Field>
          </div>
          <Field label={translateCurrent("Guardian email")}>
            <input
              type="email"
              className="input"
              value={form.guardian_email}
              onChange={(e) => setForm({ ...form, guardian_email: e.target.value })}
            />
          </Field>
          <Field label={translateCurrent("Address")}>
            <input
              className="input"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </Field>
          <Field label={translateCurrent("Status")}>
            <select
              className="input"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as Student['status'] })}
            >
              <option value="active">{translateCurrent("Active")}</option>
              <option value="transferred">{translateCurrent("Transferred")}</option>
              <option value="withdrawn">{translateCurrent("Withdrawn")}</option>
            </select>
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              {translateCurrent("Cancel")}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Add student'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
