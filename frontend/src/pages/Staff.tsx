import { useEffect, useState } from 'react';
import { Plus, Search, Users, Pencil, Trash2, UserPlus } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { Staff, StaffAccessRequest, StaffAccountRole, StaffAccessStatus } from '../lib/models';
import { useAuth } from '../lib/auth';
import { PageHeader, PasswordInput, SearchableSelect, SearchableSelectWithOther, Spinner, ErrorNote, EmptyState, Modal, Field } from '../components/ui';
import { normalizeOtherOptionValue } from '../lib/other-option';
import { useConfirm } from '../lib/useConfirm';
import { translateCurrent } from '../lib/translations';
import ProfileImageField from '../components/ProfileImageField';
import PersonAvatar from '../components/PersonAvatar';
import { removeDetachedProfileImage } from '../lib/files';
import { displayRole } from '../lib/role-label';

type AccessMethod = 'temporary_password' | 'email_invitation';

const emptyForm = {
  full_name: '',
  staff_no: '',
  department: '',
  role_title: '',
  phone: '',
  email: '',
  photo_url: '',
  is_teaching: true,
};
const departments = ['Academic', 'Administration', 'Finance', 'Health services', 'Information technology', 'Library', 'Operations', 'Student support'];
const roleTitles = ['Administrator', 'Bursar', 'Class teacher', 'Counsellor', 'Deputy headteacher', 'Headteacher', 'Librarian', 'Nurse', 'Teaching assistant', 'Teacher'];

export default function StaffPage() {
  const { school, profile } = useAuth();
  const { confirm, dialog } = useConfirm();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [staffAccess, setStaffAccess] = useState<StaffAccessStatus[]>([]);
  const [accessModalStaff, setAccessModalStaff] = useState<Staff | null>(null);
  const [accessMethod, setAccessMethod] = useState<AccessMethod>('temporary_password');
  const [accessRole, setAccessRole] = useState<StaffAccountRole>('teacher');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [accessSaving, setAccessSaving] = useState(false);

  const canEdit =
    profile?.role === 'school_owner' || profile?.role === 'school_admin' || profile?.role === 'headteacher';
  const canEditStaffNumbers = profile?.role === 'school_owner' || profile?.role === 'school_admin';

  const load = async () => {
    if (!school) return;
    setLoading(true);
    setError(null);
    try {
      const [staffData, accessData] = await Promise.all([
        api.list.staff(),
        api.list.staffAccess(),
      ]);
      setStaff(staffData);
      setStaffAccess(accessData);
    } catch (err) {
      setError(errorMessage(err, 'Could not load staff.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school?.id]);

  const filtered = staff.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.full_name.toLowerCase().includes(q) ||
      (s.staff_no ?? '').toLowerCase().includes(q) ||
      (s.department ?? '').toLowerCase().includes(q) ||
      (s.role_title ?? '').toLowerCase().includes(q)
    );
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (s: Staff) => {
    setEditing(s);
    setForm({
      full_name: s.full_name,
      staff_no: s.staff_no ?? '',
      department: s.department ?? '',
      role_title: s.role_title ?? '',
      phone: s.phone ?? '',
      email: s.email ?? '',
      photo_url: s.photo_url ?? '',
      is_teaching: s.is_teaching,
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    const payload = {
      full_name: form.full_name,
      ...(editing && canEditStaffNumbers ? { staff_no: form.staff_no.trim() || null } : {}),
      department: normalizeOtherOptionValue(form.department).trim() || null,
      role_title: normalizeOtherOptionValue(form.role_title).trim() || null,
      phone: form.phone || null,
      email: form.email || null,
      photo_url: form.photo_url || null,
      is_teaching: form.is_teaching,
    };
    try {
      if (editing) {
        await api.update.staff(editing.id, payload);
        await removeDetachedProfileImage(editing.photo_url, payload.photo_url);
      } else await api.create.staff(payload);
      setModalOpen(false);
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not save staff member.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s: Staff) => {
    if (!(await confirm({
      title: 'Remove staff member?',
      message: `Remove ${s.full_name} from staff?`,
      confirmLabel: 'Remove',
    }))) return;
    try {
      await api.remove('staff', s.id);
      await removeDetachedProfileImage(s.photo_url, null);
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not remove staff member.'));
    }
  };

  const openAccessSetup = (staffMember: Staff) => {
    const status = staffAccess.find((item) => item.staff_id === staffMember.id);
    setAccessModalStaff(staffMember);
    setAccessMethod(status?.invitation_pending ? 'email_invitation' : 'temporary_password');
    setAccessRole('teacher');
    setTemporaryPassword('');
  };

  const provisionAccess = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!accessModalStaff) return;
    setAccessSaving(true);
    setError(null);
    const payload: StaffAccessRequest = accessMethod === 'temporary_password'
      ? { method: accessMethod, role: accessRole, password: temporaryPassword }
      : { method: accessMethod, role: accessRole };
    try {
      await api.provisionStaffAccess(accessModalStaff.id, payload);
      setAccessModalStaff(null);
      setTemporaryPassword('');
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not set up staff access.'));
    } finally {
      setAccessSaving(false);
    }
  };

  return (
    <div>
      {dialog}
      <PageHeader
        title="Staff"
        subtitle={`${filtered.length} ${filtered.length === 1 ? 'staff member' : 'staff members'}`}
        action={
          canEdit ? (
            <button className="btn-primary" onClick={openAdd}>
              <Plus className="h-4 w-4" /> {translateCurrent("Add staff")}
            </button>
          ) : undefined
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} /></div>}

      <div className="card mb-4 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder={translateCurrent("Search by name, department, or role...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8 text-primary-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Users className="h-12 w-12" />}
            title={translateCurrent("No staff yet")}
            hint="Add teachers and administrative staff. Teachers can then be assigned as class teachers."
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-800/60">
                <tr>
                  <th className="table-head">{translateCurrent("Name")}</th>
                  <th className="table-head">{translateCurrent("Staff no.")}</th>
                  <th className="table-head">{translateCurrent("Department")}</th>
                  <th className="table-head">{translateCurrent("Role")}</th>
                  <th className="table-head">Contact</th>
                  {canEdit && <th className="table-head">{translateCurrent("Login access")}</th>}
                  {canEdit && <th className="table-head text-right">{translateCurrent("Actions")}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="table-cell">
                      <div className="flex items-center gap-3">
                        <PersonAvatar name={s.full_name} photoUrl={s.photo_url} />
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">{s.full_name}</p>
                          <p className="text-xs text-slate-400">{s.is_teaching ? 'Teaching' : 'Non-teaching'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">{s.staff_no ?? '—'}</td>
                    <td className="table-cell">{s.department ?? '—'}</td>
                    <td className="table-cell">{s.role_title ?? '—'}</td>
                    <td className="table-cell">
                      <p>{s.phone ?? '—'}</p>
                      {s.email && <p className="text-xs text-slate-400">{s.email}</p>}
                    </td>
                    {canEdit && (
                      <td className="table-cell">
                        {(() => {
                          const status = staffAccess.find((item) => item.staff_id === s.id);
                          if (status?.role) {
                            return (
                              <span className="text-sm">
                                {displayRole(status.role)}
                                {status.must_change_password ? ' (change password required)' : ''}
                              </span>
                            );
                          }
                          if (!s.email) return <span className="text-xs text-slate-400">Add email first</span>;
                          return (
                            <button
                              className="btn-secondary px-2 py-1 text-xs"
                              onClick={() => openAccessSetup(s)}
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              {status?.invitation_pending ? 'Resend invite' : 'Set up login'}
                            </button>
                          );
                        })()}
                      </td>
                    )}
                    {canEdit && (
                      <td className="table-cell text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => openEdit(s)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                            aria-label={translateCurrent("Edit staff")}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => void remove(s)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                            aria-label={translateCurrent("Delete staff")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit staff member' : 'Add staff member'} onClose={() => setModalOpen(false)}>
        <form onSubmit={save} className="space-y-4">
          <ProfileImageField label="Staff photo" value={form.photo_url} onChange={(photo_url) => setForm({ ...form, photo_url })} />
          <Field label={translateCurrent("Full name")}>
            <input
              className="input"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              required
            />
          </Field>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Staff number")}>
              {editing && canEditStaffNumbers
                ? <input className="input" value={form.staff_no} onChange={(e) => setForm({ ...form, staff_no: e.target.value })} placeholder="e.g. STF-0001" />
                : <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">{editing ? editing.staff_no ?? '—' : 'Generated automatically when saved'}{editing && !canEditStaffNumbers ? ' · Only a school director or admin can change this' : ''}</p>}
            </Field>
            <Field label={translateCurrent("Department")}>
              <SearchableSelectWithOther className="input" value={form.department} options={departments.map((department) => ({ value: department, label: department }))} onChange={(value) => setForm({ ...form, department: value })} otherPlaceholder="Enter a department" />
            </Field>
          </div>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Role title")}>
              <SearchableSelectWithOther className="input" value={form.role_title} options={roleTitles.map((roleTitle) => ({ value: roleTitle, label: roleTitle }))} onChange={(value) => setForm({ ...form, role_title: value })} otherPlaceholder="Enter a role title" />
            </Field>
            <Field label={translateCurrent("Type")}>
              <SearchableSelect className="input" value={form.is_teaching ? 'teaching' : 'non'} options={[
                { value: 'teaching', label: translateCurrent('Teaching staff') },
                { value: 'non', label: translateCurrent('Non-teaching staff') },
              ]} onChange={(value) => setForm({ ...form, is_teaching: value === 'teaching' })} />
            </Field>
          </div>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Phone")}>
              <input
                className="input"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+256 700 000 000"
              />
            </Field>
            <Field label={translateCurrent("Email")}>
              <input
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              {translateCurrent("Cancel")}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Add staff'}
            </button>
          </div>
        </form>
      </Modal>
      <Modal
        open={accessModalStaff !== null}
        title={translateCurrent("Set up staff login")}
        onClose={() => setAccessModalStaff(null)}
      >
        {accessModalStaff && (
          <form onSubmit={provisionAccess} className="space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Login details will be created for {accessModalStaff.full_name} ({accessModalStaff.email}).
            </p>
            <Field label={translateCurrent("Account role")}>
              <SearchableSelect className="input" value={accessRole} options={[
                ...(profile?.role !== 'headteacher' ? [
                  { value: 'school_admin', label: translateCurrent('School admin') },
                  { value: 'headteacher', label: translateCurrent('Headteacher') },
                  { value: 'bursar', label: translateCurrent('Bursar') },
                ] : []),
                { value: 'teacher', label: translateCurrent('Teacher') },
              ]} onChange={(value) => setAccessRole(value as StaffAccountRole)} />
            </Field>
            <Field label={translateCurrent("Delivery method")}>
              <SearchableSelect className="input" value={accessMethod} options={[
                { value: 'temporary_password', label: 'Temporary password (share securely)' },
                { value: 'email_invitation', label: 'Email invitation (requires an email provider)' },
              ]} onChange={(value) => setAccessMethod(value as AccessMethod)} />
            </Field>
            {accessMethod === 'temporary_password' ? (
              <>
                <Field label={translateCurrent("Temporary password (minimum 4 characters)")}>
                  <PasswordInput
                    className="input"
                    autoComplete="new-password"
                    placeholder="Enter a temporary password (4 characters minimum)"
                    minLength={4}
                    maxLength={128}
                    required
                    value={temporaryPassword}
                    onChange={(event) => setTemporaryPassword(event.target.value)}
                  />
                </Field>
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  The staff member will be required to change this password at first sign-in. Do not send it by email or chat.
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                A one-time setup link valid for 48 hours will be sent to the staff email address.
              </p>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setAccessModalStaff(null)}>
                {translateCurrent("Cancel")}
              </button>
              <button type="submit" className="btn-primary" disabled={accessSaving}>
                {accessSaving ? 'Setting up...' : 'Create login'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
