import { useEffect, useState } from 'react';
import { Plus, School, BookOpen, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { SchoolClass, Subject, Staff } from '../lib/models';
import { useAuth } from '../lib/auth';
import { PageHeader, SearchableSelect, SearchableSelectWithOther, Spinner, ErrorNote, EmptyState, Modal, Field } from '../components/ui';
import { normalizeOtherOptionValue } from '../lib/other-option';
import { useConfirm } from '../lib/useConfirm';
import { translateCurrent } from '../lib/translations';

const classLevels = [
  'Early years', 'Nursery', ...Array.from({ length: 7 }, (_, index) => `Primary ${index + 1}`),
  ...Array.from({ length: 12 }, (_, index) => `Grade ${index + 1}`),
  ...Array.from({ length: 6 }, (_, index) => `Secondary ${index + 1}`),
];
const classStreams = [...'ABCDEFGH', 'Blue', 'Green', 'Red', 'Yellow', 'East', 'West'];
const commonSubjects = [
  'Agriculture', 'Art and design', 'Biology', 'Business studies', 'Chemistry', 'Computer science',
  'Economics', 'English language', 'English literature', 'French', 'Geography', 'History',
  'Information and communication technology', 'Kiswahili', 'Mathematics', 'Music', 'Physical education',
  'Physics', 'Religious education', 'Science', 'Social studies',
];

export default function Classes() {
  const { school, profile } = useAuth();
  const { confirm, dialog } = useConfirm();
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [classModal, setClassModal] = useState(false);
  const [subjectModal, setSubjectModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [classForm, setClassForm] = useState({ name: '', level: '', stream: '', capacity: '40', class_teacher_id: '' });
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '' });

  const canEdit =
    profile?.role === 'school_owner' || profile?.role === 'school_admin' || profile?.role === 'headteacher';

  const load = async () => {
    if (!school) return;
    setLoading(true);
    setError(null);
    try {
      const [classData, subjectData, staffData] = await Promise.all([
        api.list.classes(),
        api.list.subjects(),
        canEdit ? api.list.staff() : Promise.resolve([]),
      ]);
      setClasses(classData);
      setSubjects(subjectData);
      setStaff(staffData);
    } catch (err) {
      setError(errorMessage(err, 'Could not load classes and subjects.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school?.id]);

  const subjectOptions = commonSubjects
    .filter((name) => !subjects.some((subject) => subject.name.toLocaleLowerCase() === name.toLocaleLowerCase()))
    .map((name) => ({ value: name, label: name }));

  const saveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    try {
      await api.create.class({
        name: classForm.name,
        level: normalizeOtherOptionValue(classForm.level).trim() || null,
        stream: normalizeOtherOptionValue(classForm.stream).trim() || null,
        capacity: Number(classForm.capacity) || 40,
        class_teacher_id: classForm.class_teacher_id || null,
      });
      setClassModal(false);
      setClassForm({ name: '', level: '', stream: '', capacity: '40', class_teacher_id: '' });
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not create class.'));
    } finally {
      setSaving(false);
    }
  };

  const saveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    try {
      await api.create.subject({ name: normalizeOtherOptionValue(subjectForm.name).trim(), code: subjectForm.code || null });
      setSubjectModal(false);
      setSubjectForm({ name: '', code: '' });
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not create subject.'));
    } finally {
      setSaving(false);
    }
  };

  const removeClass = async (c: SchoolClass) => {
    if (!(await confirm({
      title: 'Delete class?',
      message: `Delete "${c.name}"? Students will be unassigned but not deleted.`,
    }))) return;
    try {
      await api.remove('classes', c.id);
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not delete class.'));
    }
  };

  const removeSubject = async (s: Subject) => {
    if (!(await confirm({ title: 'Delete subject?', message: `Delete "${s.name}"?` }))) return;
    try {
      await api.remove('subjects', s.id);
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not delete subject.'));
    }
  };

  return (
    <div>
      {dialog}
      <PageHeader
        title="Classes & Subjects"
        subtitle="Organize your school's classes, streams, and subjects."
        action={
          canEdit ? (
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => setSubjectModal(true)}>
                <BookOpen className="h-4 w-4" /> {translateCurrent("Add subject")}
              </button>
              <button className="btn-primary" onClick={() => setClassModal(true)}>
                <Plus className="h-4 w-4" /> {translateCurrent("Add class")}
              </button>
            </div>
          ) : undefined
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} /></div>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8 text-primary-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Classes ({classes.length})
            </h2>
            {classes.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon={<School className="h-12 w-12" />}
                  title={translateCurrent("No classes yet")}
                  hint="Create classes like 'Grade 5' or 'Senior Two Blue' to place students in."
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {classes.map((c) => {
                  const teacher = staff.find((s) => s.id === c.class_teacher_id);
                  return (
                    <div key={c.id} className="card p-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {translateCurrent("Capacity")} {c.capacity}
                            {c.level ? ` · Level ${c.level}` : ''}
                            {c.stream ? ` · Stream ${c.stream}` : ''}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {teacher ? `Teacher: ${teacher.full_name}` : 'No class teacher assigned'}
                          </p>
                        </div>
                        {canEdit && (
                          <button
                            onClick={() => void removeClass(c)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                            aria-label={translateCurrent("Delete class")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Subjects ({subjects.length})
            </h2>
            {subjects.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon={<BookOpen className="h-12 w-12" />}
                  title={translateCurrent("No subjects yet")}
                  hint="Add subjects like Mathematics or English that exams will be taken in."
                />
              </div>
            ) : (
              <div className="card divide-y divide-slate-100 dark:divide-slate-800">
                {subjects.map((s) => (
                  <div key={s.id} className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-accent-50 p-2 text-accent-600 dark:bg-accent-900/40 dark:text-accent-300">
                        <BookOpen className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{s.name}</p>
                        {s.code && <p className="text-xs text-slate-400">{s.code}</p>}
                      </div>
                    </div>
                    {canEdit && (
                      <button
                        onClick={() => void removeSubject(s)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                        aria-label={translateCurrent("Delete subject")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={classModal} title={translateCurrent("Add class")} onClose={() => setClassModal(false)}>
        <form onSubmit={saveClass} className="space-y-4">
          <Field label={translateCurrent("Class name")}>
            <input
              className="input"
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              placeholder="e.g. Grade 5 Blue"
              required
            />
          </Field>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Level (optional)")}>
              <SearchableSelectWithOther className="input" value={classForm.level} options={classLevels.map((level) => ({ value: level, label: level }))} onChange={(value) => setClassForm({ ...classForm, level: value })} otherPlaceholder="Enter a level" />
            </Field>
            <Field label={translateCurrent("Stream (optional)")}>
              <SearchableSelectWithOther className="input" value={classForm.stream} options={classStreams.map((stream) => ({ value: stream, label: stream }))} onChange={(value) => setClassForm({ ...classForm, stream: value })} otherPlaceholder="Enter a stream" />
            </Field>
          </div>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Capacity")}>
              <input
                type="number"
                min={1}
                className="input"
                value={classForm.capacity}
                onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })}
              />
            </Field>
            <Field label={translateCurrent("Class teacher")}>
              <SearchableSelect
                className="input"
                value={classForm.class_teacher_id}
                options={staff.map((person) => ({ value: person.id, label: person.full_name }))}
                searchPlaceholder="Search teachers"
                emptyLabel={translateCurrent("None")}
                onChange={(value) => setClassForm({ ...classForm, class_teacher_id: value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setClassModal(false)}>
              {translateCurrent("Cancel")}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Add class'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={subjectModal} title={translateCurrent("Add subject")} onClose={() => setSubjectModal(false)}>
        <form onSubmit={saveSubject} className="space-y-4">
          <Field label={translateCurrent("Subject name")}>
            <SearchableSelectWithOther className="input" value={subjectForm.name} options={subjectOptions} onChange={(value) => setSubjectForm({ ...subjectForm, name: value })} otherPlaceholder="Enter a subject name" required maxLength={120} />
          </Field>
          <Field label={translateCurrent("Code (optional)")}>
            <input
              className="input"
              value={subjectForm.code}
              onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
              placeholder="e.g. MATH"
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setSubjectModal(false)}>
              {translateCurrent("Cancel")}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Add subject'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
