import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import type { Exam, SchoolClass, SchoolEvent, Term } from '../lib/models';
import { useAuth } from '../lib/auth';
import { EmptyState, ErrorNote, Field, Modal, PageHeader, SearchableSelect, Spinner } from '../components/ui';
import { useConfirm } from '../lib/useConfirm';

type CalendarItem = { id: string; title: string; date: string; kind: string; detail?: string; deletable?: boolean };
const today = () => new Date().toISOString().slice(0, 10);
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function AcademicCalendar() {
  const { profile } = useAuth();
  const { confirm, dialog } = useConfirm();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', event_type: 'event' as SchoolEvent['event_type'], start_date: today(), end_date: today(), start_time: '', end_time: '', class_id: '' });
  const canEdit = ['school_owner', 'school_admin', 'headteacher'].includes(profile?.role ?? '');

  const load = async () => {
    setLoading(true); setError(null);
    try {
      const [schoolEvents, schoolTerms, schoolExams, schoolClasses] = await Promise.all([api.list.schoolEvents(), api.list.terms(), api.list.exams(), api.list.classes()]);
      setEvents(schoolEvents); setTerms(schoolTerms); setExams(schoolExams); setClasses(schoolClasses);
    } catch (loadError) { setError(errorMessage(loadError, 'Could not load the academic calendar.')); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const items = useMemo<CalendarItem[]>(() => {
    const all: CalendarItem[] = events.map((event) => ({ id: event.id, title: event.title, date: event.start_date, kind: event.event_type, detail: event.start_time ? event.start_time.slice(0, 5) : undefined, deletable: true }));
    for (const term of terms) if (term.start_date) all.push({ id: `term-start-${term.id}`, title: `${term.name} begins`, date: term.start_date, kind: 'term' });
    for (const term of terms) if (term.end_date) all.push({ id: `term-end-${term.id}`, title: `${term.name} ends`, date: term.end_date, kind: 'term' });
    for (const exam of exams) if (exam.exam_date) all.push({ id: `exam-${exam.id}`, title: exam.name, date: exam.exam_date, kind: 'exam' });
    return all.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }, [events, terms, exams]);
  const monthItems = items.filter((item) => item.date.slice(0, 7) === dateKey(month).slice(0, 7));
  const firstGridDay = new Date(month.getFullYear(), month.getMonth(), 1 - ((month.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, index) => new Date(firstGridDay.getFullYear(), firstGridDay.getMonth(), firstGridDay.getDate() + index));
  const itemsForDay = (date: string) => items.filter((item) => item.date === date);

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(null);
    try {
      await api.create.schoolEvent({ ...form, description: form.description || null, start_time: form.start_time || null, end_time: form.end_time || null, class_id: form.class_id || null });
      setOpen(false); setForm({ title: '', description: '', event_type: 'event', start_date: today(), end_date: today(), start_time: '', end_time: '', class_id: '' });
      await load();
    } catch (saveError) { setError(errorMessage(saveError, 'Could not save the calendar event.')); }
    finally { setSaving(false); }
  };
  const remove = async (item: CalendarItem) => {
    if (!item.deletable || !(await confirm({ title: 'Delete this event?', message: `Remove “${item.title}” from the school calendar?` }))) return;
    try { await api.remove('school-events', item.id); await load(); }
    catch (removeError) { setError(errorMessage(removeError, 'Could not delete this event.')); }
  };

  return <div>{dialog}<PageHeader title="Academic calendar" subtitle="See term dates, exams, school events, holidays, and closures together." action={canEdit ? <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add event</button> : undefined} />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}
    {loading ? <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div> : <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-5"><button className="btn-secondary px-3" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft className="h-4 w-4" /></button><h2 className="text-base font-semibold text-slate-900 dark:text-white">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2><button className="btn-secondary px-3" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight className="h-4 w-4" /></button></div>
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">{day}</div>)}</div>
        <div className="grid grid-cols-7">{days.map((day) => { const key = dateKey(day); const dayItems = itemsForDay(key); const currentMonth = day.getMonth() === month.getMonth(); return <div key={key} className={`min-h-20 border-b border-r border-slate-100 p-1.5 dark:border-slate-800 sm:min-h-24 sm:p-2 ${currentMonth ? '' : 'bg-slate-50/70 dark:bg-slate-950/60'}`}><span className={`text-xs ${key === today() ? 'grid h-6 w-6 place-items-center rounded-full bg-primary-700 font-semibold text-white' : currentMonth ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400'}`}>{day.getDate()}</span><div className="mt-1 space-y-1">{dayItems.slice(0, 2).map((item) => <div key={item.id} title={item.title} className={`truncate rounded px-1 py-0.5 text-[10px] font-medium ${item.kind === 'exam' ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : item.kind === 'term' ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200' : 'bg-primary-100 text-primary-900 dark:bg-primary-950 dark:text-primary-200'}`}>{item.title}</div>)}{dayItems.length > 2 && <span className="text-[10px] text-slate-500">+{dayItems.length - 2} more</span>}</div></div>; })}</div>
      </section>
      <section className="card overflow-hidden"><div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h2 className="font-semibold text-slate-900 dark:text-white">This month</h2><p className="mt-1 text-sm text-slate-500">{monthItems.length} scheduled item{monthItems.length === 1 ? '' : 's'}</p></div>{monthItems.length ? <ul className="divide-y divide-slate-100 dark:divide-slate-800">{monthItems.map((item) => <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3.5"><div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{new Date(`${item.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}{item.detail ? ` · ${item.detail}` : ''}</p><p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p><p className="mt-1 text-xs capitalize text-slate-500">{item.kind}</p></div>{item.deletable && canEdit && <button className="btn-secondary px-2.5" aria-label={`Delete ${item.title}`} onClick={() => void remove(item)}><Trash2 className="h-4 w-4" /></button>}</li>)}</ul> : <EmptyState icon={<CalendarDays className="h-9 w-9" />} title="Nothing scheduled this month" hint="Term boundaries, exam dates, and school events will appear here." />}</section>
    </div>}
    <p className="mt-4 text-xs text-slate-500">Manage term dates under <Link className="font-medium text-primary-700 hover:underline dark:text-primary-300" to="/terms">Academic Terms</Link> and exam dates under Exams & Marks.</p>
    <Modal open={open} onClose={() => setOpen(false)} title="Add school calendar event"><form className="space-y-4" onSubmit={(event) => void save(event)}><Field label="Event title"><input className="input" required maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field><Field label="Type"><SearchableSelect className="input" value={form.event_type} options={[{ value: 'event', label: 'School event' }, { value: 'holiday', label: 'Holiday' }, { value: 'meeting', label: 'Meeting' }, { value: 'closure', label: 'School closure' }]} onChange={(value) => setForm({ ...form, event_type: value as SchoolEvent['event_type'] })} /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="Starts"><input type="date" className="input" required value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value, end_date: form.end_date < event.target.value ? event.target.value : form.end_date })} /></Field><Field label="Ends"><input type="date" className="input" required min={form.start_date} value={form.end_date} onChange={(event) => setForm({ ...form, end_date: event.target.value })} /></Field><Field label="Start time (optional)"><input type="time" className="input" value={form.start_time} onChange={(event) => setForm({ ...form, start_time: event.target.value })} /></Field><Field label="End time (optional)"><input type="time" className="input" value={form.end_time} onChange={(event) => setForm({ ...form, end_time: event.target.value })} /></Field></div><Field label="Class (optional)"><SearchableSelect className="input" value={form.class_id} options={classes.map((item) => ({ value: item.id, label: item.name }))} emptyLabel="All school" searchPlaceholder="Search classes" onChange={(value) => setForm({ ...form, class_id: value })} /></Field><Field label="Details (optional)"><textarea className="input min-h-24" maxLength={2000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field><div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Save event</button></div></form></Modal>
  </div>;
}
