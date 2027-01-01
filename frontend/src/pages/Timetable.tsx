import { useEffect, useMemo, useState } from 'react';
import { Clock3, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { SchoolClass, Staff, Subject, TimetableEntry } from '../lib/models';
import { useAuth } from '../lib/auth';
import { EmptyState, ErrorNote, Field, Modal, PageHeader, SearchableSelect, Spinner } from '../components/ui';
import { useConfirm } from '../lib/useConfirm';

const weekdays = [{ value: 1, label: 'Monday' }, { value: 2, label: 'Tuesday' }, { value: 3, label: 'Wednesday' }, { value: 4, label: 'Thursday' }, { value: 5, label: 'Friday' }, { value: 6, label: 'Saturday' }, { value: 7, label: 'Sunday' }];

export default function Timetable() {
  const { profile } = useAuth();
  const { confirm, dialog } = useConfirm();
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [filterClass, setFilterClass] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ class_id: '', subject_id: '', staff_id: '', day_of_week: '1', starts_at: '08:00', ends_at: '08:40', room: '', effective_from: '', effective_until: '' });
  const canEdit = ['school_owner', 'school_admin', 'headteacher'].includes(profile?.role ?? '');

  const load = async () => {
    setLoading(true); setError(null);
    try {
      const [rows, schoolClasses, schoolSubjects, schoolStaff] = await Promise.all([api.list.timetable(), api.list.classes(), api.list.subjects(), api.list.staff()]);
      setEntries(rows); setClasses(schoolClasses); setSubjects(schoolSubjects); setStaff(schoolStaff);
    } catch (loadError) { setError(errorMessage(loadError, 'Could not load the class timetable.')); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const visible = useMemo(() => entries.filter((entry) => !filterClass || entry.class_id === filterClass).sort((a, b) => a.day_of_week - b.day_of_week || a.starts_at.localeCompare(b.starts_at)), [entries, filterClass]);
  const className = (id: string) => classes.find((item) => item.id === id)?.name ?? 'Class unavailable';
  const subjectName = (id: string | null) => subjects.find((item) => item.id === id)?.name ?? 'Study period';
  const teacherName = (id: string | null) => staff.find((item) => item.id === id)?.full_name ?? 'Not assigned';

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(null);
    try {
      await api.create.timetableEntry({ class_id: form.class_id, subject_id: form.subject_id || null, staff_id: form.staff_id || null, day_of_week: Number(form.day_of_week), starts_at: form.starts_at, ends_at: form.ends_at, room: form.room || null, effective_from: form.effective_from || null, effective_until: form.effective_until || null });
      setOpen(false); await load();
    } catch (saveError) { setError(errorMessage(saveError, 'Could not save this timetable entry.')); }
    finally { setSaving(false); }
  };
  const remove = async (entry: TimetableEntry) => {
    if (!(await confirm({ title: 'Remove timetable entry?', message: `${subjectName(entry.subject_id)} for ${className(entry.class_id)} will be removed.` }))) return;
    try { await api.remove('class-timetable', entry.id); await load(); }
    catch (removeError) { setError(errorMessage(removeError, 'Could not remove timetable entry.')); }
  };

  return <div>{dialog}<PageHeader title="Class timetable" subtitle="Plan lessons by class, teacher, day, and room." action={canEdit ? <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add lesson</button> : undefined} />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}
    <div className="card mb-4 p-4"><Field label="Filter by class"><SearchableSelect className="input sm:max-w-sm" value={filterClass} options={classes.map((item) => ({ value: item.id, label: item.name }))} emptyLabel="All classes" searchPlaceholder="Search classes" onChange={setFilterClass} /></Field></div>
    {loading ? <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div> : visible.length === 0 ? <div className="card"><EmptyState icon={<Clock3 className="h-10 w-10" />} title="No lessons scheduled" hint={filterClass ? 'Add lessons for this class or choose another class.' : 'Add a class, subject, teacher, day, and time to build the timetable.'} /></div> : <div className="space-y-5">{weekdays.map((day) => { const dayEntries = visible.filter((entry) => entry.day_of_week === day.value); if (!dayEntries.length) return null; return <section key={day.value} className="card overflow-hidden"><div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800"><h2 className="font-semibold text-slate-900 dark:text-white">{day.label}</h2></div><div className="divide-y divide-slate-100 dark:divide-slate-800">{dayEntries.map((entry) => <article key={entry.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="text-sm font-semibold text-primary-800 dark:text-primary-300">{entry.starts_at.slice(0, 5)}–{entry.ends_at.slice(0, 5)}</p><h3 className="mt-1 font-medium text-slate-900 dark:text-white">{subjectName(entry.subject_id)}</h3><p className="mt-1 text-sm text-slate-500">{className(entry.class_id)} · {teacherName(entry.staff_id)}{entry.room ? ` · ${entry.room}` : ''}</p></div>{canEdit && <button className="btn-secondary px-2.5" aria-label={`Remove ${subjectName(entry.subject_id)} timetable entry`} onClick={() => void remove(entry)}><Trash2 className="h-4 w-4" /></button>}</article>)}</div></section>; })}</div>}
    <Modal open={open} onClose={() => setOpen(false)} title="Schedule a lesson"><form className="space-y-4" onSubmit={(event) => void save(event)}><Field label="Class" required><SearchableSelect className="input" value={form.class_id} options={classes.map((item) => ({ value: item.id, label: item.name }))} searchPlaceholder="Search classes" emptyLabel="Choose a class" onChange={(value) => setForm({ ...form, class_id: value })} /></Field><Field label="Subject"><SearchableSelect className="input" value={form.subject_id} options={subjects.map((item) => ({ value: item.id, label: item.name }))} searchPlaceholder="Search subjects" emptyLabel="Study period" onChange={(value) => setForm({ ...form, subject_id: value })} /></Field><Field label="Teacher"><SearchableSelect className="input" value={form.staff_id} options={staff.filter((item) => item.is_teaching).map((item) => ({ value: item.id, label: item.full_name }))} searchPlaceholder="Search teachers" emptyLabel="No teacher assigned" onChange={(value) => setForm({ ...form, staff_id: value })} /></Field><div className="grid gap-4 sm:grid-cols-3"><Field label="Day" required><SearchableSelect className="input" value={form.day_of_week} options={weekdays.map((item) => ({ value: String(item.value), label: item.label }))} onChange={(value) => setForm({ ...form, day_of_week: value })} /></Field><Field label="Starts"><input className="input" type="time" required value={form.starts_at} onChange={(event) => setForm({ ...form, starts_at: event.target.value })} /></Field><Field label="Ends"><input className="input" type="time" required value={form.ends_at} onChange={(event) => setForm({ ...form, ends_at: event.target.value })} /></Field></div><Field label="Room (optional)"><input className="input" maxLength={100} value={form.room} onChange={(event) => setForm({ ...form, room: event.target.value })} /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="Effective from (optional)"><input className="input" type="date" value={form.effective_from} onChange={(event) => setForm({ ...form, effective_from: event.target.value })} /></Field><Field label="Effective until (optional)"><input className="input" type="date" min={form.effective_from || undefined} value={form.effective_until} onChange={(event) => setForm({ ...form, effective_until: event.target.value })} /></Field></div><div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Save lesson</button></div></form></Modal>
  </div>;
}
