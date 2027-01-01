import { useEffect, useRef, useState } from 'react';
import { Plus, Search, Users, Pencil, UserPlus, UserMinus, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import type { SchoolClass, Student } from '../lib/models';
import { useAuth } from '../lib/auth';
import { PageHeader, SearchableSelect, SearchableSelectWithOther, Spinner, ErrorNote, EmptyState, Modal, Field, StatusBadge } from '../components/ui';
import { normalizeOtherOptionValue } from '../lib/other-option';
import { useConfirm } from '../lib/useConfirm';
import { translateCurrent } from '../lib/translations';
import ProfileImageField from '../components/ProfileImageField';
import PersonAvatar from '../components/PersonAvatar';
import { removeDetachedProfileImage } from '../lib/files';

const emptyForm = {
  first_name: '',
  last_name: '',
  gender: '' as '' | Exclude<Student['gender'], null>,
  date_of_birth: '',
  class_id: '',
  guardian_name: '',
  guardian_phone: '',
  guardian_email: '',
  address: '',
  photo_url: '',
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
  const [portalStudent, setPortalStudent] = useState<Student | null>(null);
  const [portalRole, setPortalRole] = useState<'parent' | 'student'>('parent');
  const [portalEmail, setPortalEmail] = useState('');
  const [portalName, setPortalName] = useState('');
  const [portalRelationship, setPortalRelationship] = useState('Parent');
  const [guardianAuthorized, setGuardianAuthorized] = useState(false);
  const [portalSaving, setPortalSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const canEdit = profile?.role !== 'teacher' && profile?.role !== 'parent' && profile?.role !== 'student';
  const canViewHistory = ['school_owner', 'school_admin', 'headteacher', 'teacher', 'bursar'].includes(profile?.role ?? '');
  const canDelete = profile?.role === 'school_owner' || profile?.role === 'school_admin';
  const canManagePortal = canDelete;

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
      guardian_name: s.guardian_name ?? '',
      guardian_phone: s.guardian_phone ?? '',
      guardian_email: s.guardian_email ?? '',
      address: s.address ?? '',
      photo_url: s.photo_url ?? '',
      status: s.status,
    });
    setModalOpen(true);
  };

  const openPortalAccess = (student: Student) => {
    setPortalStudent(student);
    setPortalRole('parent');
    setPortalEmail(student.guardian_email ?? '');
    setPortalName(student.guardian_name ?? '');
    setPortalRelationship('Parent');
    setGuardianAuthorized(false);
    setError(null);
  };

  const invitePortal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!portalStudent) return;
    setPortalSaving(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.inviteStudentPortalAccess({
        student_id: portalStudent.id,
        email: portalEmail,
        full_name: portalName,
        role: portalRole,
        relationship: portalRole === 'parent' ? normalizeOtherOptionValue(portalRelationship).trim() || null : null,
        guardian_authorized: guardianAuthorized,
      });
      setPortalStudent(null);
      setNotice(result.linked_existing
        ? 'The existing account is now linked to this student.'
        : `A portal invitation was sent to ${portalEmail}.`);
    } catch (inviteError) {
      setError(errorMessage(inviteError, 'Could not set up portal access.'));
    } finally {
      setPortalSaving(false);
    }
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
      guardian_name: form.guardian_name || null,
      guardian_phone: form.guardian_phone || null,
      guardian_email: form.guardian_email || null,
      address: form.address || null,
      photo_url: form.photo_url || null,
      status: form.status,
    };
    try {
      if (editing) {
        await api.update.student(editing.id, payload);
        await removeDetachedProfileImage(editing.photo_url, payload.photo_url);
      } else await api.create.student(payload);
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
      title: 'Withdraw student?',
      message: `Mark ${s.first_name} ${s.last_name} as withdrawn? Their attendance, results, and fee history will remain in the school records.`,
      confirmLabel: 'Withdraw student',
    }))) return;
    try {
      await api.remove('students', s.id);
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not remove student.'));
    }
  };

  return (
    <div>
      {dialog}
      <PageHeader
        title="Students"
        subtitle={`${total} ${total === 1 ? 'student' : 'students'}`}
        action={
          canEdit ? (
            <button onClick={openAdd} className="btn-primary">
              <Plus className="h-4 w-4" /> {translateCurrent("Add student")}
            </button>
          ) : undefined
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{notice}</p>}

      <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder={translateCurrent("Search by name or student ID...")}
            aria-label={translateCurrent("Search students by name or student ID")}
            maxLength={120}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <SearchableSelect
          className="input sm:w-56"
          value={classFilter}
          options={classes.map((item) => ({ value: item.id, label: item.name }))}
          searchPlaceholder="Search classes"
          emptyLabel={translateCurrent("All classes")}
          onChange={(value) => {
            setClassFilter(value);
            setPage(1);
          }}
        />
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
                  <th className="table-head">{translateCurrent("Student ID")}</th>
                  <th className="table-head">{translateCurrent("Class")}</th>
                  <th className="table-head">{translateCurrent("Guardian")}</th>
                  <th className="table-head">{translateCurrent("Status")}</th>
                  {(canEdit || canViewHistory) && <th className="table-head text-right">{canEdit ? translateCurrent("Actions") : 'History'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="table-cell">
                      <div className="flex items-center gap-3">
                        <PersonAvatar name={`${s.first_name} ${s.last_name}`} photoUrl={s.photo_url} />
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">
                            {s.first_name} {s.last_name}
                          </p>
                          <p className="text-xs text-slate-400 capitalize">{s.gender ?? ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">{s.admission_no}</td>
                    <td className="table-cell">{className(s.class_id)}</td>
                    <td className="table-cell">
                      <p>{s.guardian_name ?? '—'}</p>
                      {s.guardian_phone && <p className="text-xs text-slate-400">{s.guardian_phone}</p>}
                    </td>
                    <td className="table-cell">
                      <StatusBadge status={s.status} />
                    </td>
                    {(canEdit || canViewHistory) && (
                      <td className="table-cell text-right">
                        <div className="flex justify-end gap-1">
                          {canEdit && <button
                            onClick={() => openEdit(s)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                            aria-label={translateCurrent("Edit student")}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>}
                          {canViewHistory && <Link to={`/students/${s.id}/history`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-primary-700 dark:hover:bg-slate-800 dark:hover:text-primary-300" aria-label={`View ${s.first_name} ${s.last_name} history`} title="Student history"><History className="h-4 w-4" /></Link>}
                          {canManagePortal && <button
                            onClick={() => openPortalAccess(s)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-primary-50 hover:text-primary-700 dark:hover:bg-primary-950"
                            aria-label={`Set up family portal access for ${s.first_name} ${s.last_name}`}
                            title="Set up family portal access"
                          ><UserPlus className="h-4 w-4" /></button>}
                          {canDelete && s.status === 'active' && (
                            <button
                              onClick={() => void remove(s)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                              aria-label={`Withdraw ${s.first_name} ${s.last_name}`}
                              title="Withdraw student and keep records"
                            >
                              <UserMinus className="h-4 w-4" />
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
          <ProfileImageField label="Student photo" value={form.photo_url} onChange={(photo_url) => setForm({ ...form, photo_url })} />
          {editing ? <Field label={translateCurrent("Student ID")}><input className="input" value={editing.admission_no} readOnly /></Field> : <p className="text-sm text-slate-500">A student ID will be assigned automatically when this record is saved.</p>}
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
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
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Gender")}>
              <SearchableSelect className="input" value={form.gender} placeholder={translateCurrent('Select...')} options={[
                { value: 'male', label: translateCurrent('Male') },
                { value: 'female', label: translateCurrent('Female') },
                { value: 'other', label: translateCurrent('Other') },
              ]} onChange={(value) => setForm({ ...form, gender: value as '' | Exclude<Student['gender'], null> })} />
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
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Class")}>
              <SearchableSelect
                className="input"
                value={form.class_id}
                options={classes.map((item) => ({ value: item.id, label: item.name }))}
                searchPlaceholder="Search classes"
                emptyLabel="Unassigned"
                onChange={(value) => setForm({ ...form, class_id: value })}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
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
            <SearchableSelect className="input" value={form.status} options={[
              { value: 'active', label: translateCurrent('Active') },
              { value: 'transferred', label: translateCurrent('Transferred') },
              { value: 'withdrawn', label: translateCurrent('Withdrawn') },
              { value: 'graduated', label: 'Graduated' },
            ]} onChange={(value) => setForm({ ...form, status: value as Student['status'] })} />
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
      <Modal open={portalStudent !== null} title="Set up family portal access" onClose={() => setPortalStudent(null)}>
        {portalStudent && <form onSubmit={(event) => void invitePortal(event)} className="space-y-4">
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">Give a parent or student a private sign-in to records for {portalStudent.first_name} {portalStudent.last_name}.</p>
          <Field label="Account type"><SearchableSelect className="input" value={portalRole} options={[
            { value: 'parent', label: 'Parent or guardian' }, { value: 'student', label: 'Student' },
          ]} onChange={(value) => {
            const next = value as 'parent' | 'student';
            setPortalRole(next);
            if (next === 'student') { setPortalName(`${portalStudent.first_name} ${portalStudent.last_name}`); setPortalRelationship(''); }
            else { setPortalName(portalStudent.guardian_name ?? ''); setPortalRelationship('Parent'); }
          }} /></Field>
          <Field label="Full name"><input className="input" value={portalName} onChange={(event) => setPortalName(event.target.value)} maxLength={120} required /></Field>
          <Field label="Email address"><input className="input" type="email" autoComplete="email" value={portalEmail} onChange={(event) => setPortalEmail(event.target.value)} maxLength={254} required /></Field>
          {portalRole === 'parent' && <Field label="Relationship to student (optional)"><SearchableSelectWithOther className="input" value={portalRelationship} options={['Parent', 'Legal guardian', 'Grandparent', 'Foster parent', 'Caregiver'].map((relationship) => ({ value: relationship, label: relationship }))} onChange={setPortalRelationship} otherPlaceholder="Enter the relationship" maxLength={80} /></Field>}
          {portalRole === 'parent' && <label className="flex items-start gap-2 text-sm leading-6 text-slate-600 dark:text-slate-300"><input type="checkbox" className="mt-1 accent-primary-600" checked={guardianAuthorized} onChange={(event) => setGuardianAuthorized(event.target.checked)} required /><span>I confirm I am authorized to share this student’s information with this parent or guardian.</span></label>}
          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">New accounts receive a one-time invitation by email. An existing parent or student account is linked directly and keeps its current password.</p>
          <div className="flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={() => setPortalStudent(null)}>Cancel</button><button type="submit" className="btn-primary" disabled={portalSaving}>{portalSaving && <Spinner />}{portalSaving ? 'Saving' : 'Continue'}</button></div>
        </form>}
      </Modal>
    </div>
  );
}
