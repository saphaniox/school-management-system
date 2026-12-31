import { useEffect, useMemo, useState } from 'react';
import { Plus, FileText, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { Exam, SchoolClass, Subject, Student, Term } from '../lib/models';
import { useAuth } from '../lib/auth';
import { PageHeader, Spinner, ErrorNote, EmptyState, Modal, Field } from '../components/ui';
import { useConfirm } from '../lib/useConfirm';
import ReportCard from '../components/ReportCard';
import { gradeFor } from '../lib/grading';
import { translateCurrent } from '../lib/translations';

export default function Exams() {
  const { school, profile } = useAuth();
  const { confirm, dialog } = useConfirm();
  const [exams, setExams] = useState<Exam[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [savingMarks, setSavingMarks] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reportStudent, setReportStudent] = useState<Student | null>(null);
  const [form, setForm] = useState({ name: '', class_id: '', subject_id: '', term_id: '', max_marks: '100', exam_date: '' });

  const canEdit =
    profile?.role === 'school_owner' ||
    profile?.role === 'school_admin' ||
    profile?.role === 'headteacher' ||
    profile?.role === 'teacher';
  const canDelete = profile?.role === 'school_owner' || profile?.role === 'school_admin';
  const enteredMarkCount = students.filter((student) => marks[student.id] !== undefined && marks[student.id] !== '').length;

  const load = async () => {
    if (!school) return;
    setLoading(true);
    setError(null);
    try {
      const [examData, classData, subjectData, termData] = await Promise.all([
        api.list.exams(),
        api.list.classes(),
        api.list.subjects(),
        api.list.terms(),
      ]);
      setExams(examData);
      setClasses(classData);
      setSubjects(subjectData);
      setTerms(termData);
    } catch (err) {
      setError(errorMessage(err, 'Could not load exams.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school?.id]);

  const openExam = async (exam: Exam) => {
    setSelectedExam(exam);
    setMarks({});
    try {
      const [studentData, markData] = await Promise.all([
        api.list.students({ status: 'active', class_id: exam.class_id ?? undefined, sort: 'first_name' }),
        api.list.marks({ exam_id: exam.id }),
      ]);
      setStudents(studentData);
      const next: Record<string, string> = {};
      for (const row of markData) next[row.student_id] = row.score === null ? '' : String(row.score);
      setMarks(next);
    } catch (err) {
      setError(errorMessage(err, 'Could not load exam marks.'));
    }
  };

  const saveMarks = async () => {
    if (!school || !selectedExam) return;
    setSavingMarks(true);
    setError(null);
    const rows = students
      .filter((s) => marks[s.id] !== undefined && marks[s.id] !== '')
      .map((s) => ({
        student_id: s.id,
        score: Number(marks[s.id]),
      }));
    try {
      if (rows.length === 0) throw new Error('Enter at least one score before saving.');
      if (rows.length > 1000) throw new Error('Save no more than 1,000 scores at a time.');
      await api.saveMarks(selectedExam.id, rows);
      setSelectedExam(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not save marks.'));
    } finally {
      setSavingMarks(false);
    }
  };

  const createExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    try {
      await api.create.exam({
        name: form.name,
        class_id: form.class_id || null,
        subject_id: form.subject_id || null,
        term_id: form.term_id || null,
        max_marks: Number(form.max_marks) || 100,
        exam_date: form.exam_date || null,
      });
      setModalOpen(false);
      setForm({ name: '', class_id: '', subject_id: '', term_id: '', max_marks: '100', exam_date: '' });
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not create exam.'));
    } finally {
      setSaving(false);
    }
  };

  const removeExam = async (exam: Exam) => {
    if (!(await confirm({
      title: 'Delete exam?',
      message: `Delete "${exam.name}" and all its marks?`,
    }))) return;
    try {
      await api.remove('exams', exam.id);
      void load();
    } catch (err) {
      setError(errorMessage(err, 'Could not delete exam.'));
    }
  };

  const examMeta = useMemo(
    () => ({
      className: (id: string | null) => classes.find((c) => c.id === id)?.name ?? 'All classes',
      subjectName: (id: string | null) => subjects.find((s) => s.id === id)?.name ?? 'General',
      termName: (id: string | null) => terms.find((t) => t.id === id)?.name ?? null,
    }),
    [classes, subjects, terms]
  );

  if (selectedExam) {
    return (
      <div>
        <PageHeader
          title={selectedExam.name}
          subtitle={`${examMeta.className(selectedExam.class_id)} · ${examMeta.subjectName(selectedExam.subject_id)} · Out of ${Number(selectedExam.max_marks)}`}
          action={
            <button className="btn-secondary" onClick={() => setSelectedExam(null)}>
              Back to exams
            </button>
          }
        />
        {error && <div className="mb-4"><ErrorNote message={error} /></div>}
        {enteredMarkCount > 1000 && (
          <div className="mb-4"><ErrorNote message="Save no more than 1,000 scores at a time." /></div>
        )}
        {students.length === 0 ? (
          <div className="card">
            <EmptyState title={translateCurrent("No students in this class")} hint="Assign students to the class first." />
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-800/60">
                <tr>
                  <th className="table-head">{translateCurrent("Student")}</th>
                  <th className="table-head">{translateCurrent("Score")}</th>
                  <th className="table-head">%</th>
                  <th className="table-head">{translateCurrent("Grade")}</th>
                  <th className="table-head text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {students.map((s) => {
                  const raw = marks[s.id] ?? '';
                  const score = raw === '' ? null : Number(raw);
                  const percent = score === null || Number.isNaN(score) ? null : (score / Number(selectedExam.max_marks)) * 100;
                  const grade = percent === null ? null : gradeFor(percent, school);
                  return (
                    <tr key={s.id}>
                      <td className="table-cell font-medium text-slate-900 dark:text-white">
                        {s.first_name} {s.last_name}
                      </td>
                      <td className="table-cell">
                        <input
                          type="number"
                          min={0}
                          max={Number(selectedExam.max_marks)}
                          className="input w-28"
                          value={raw}
                          onChange={(e) => setMarks({ ...marks, [s.id]: e.target.value })}
                          disabled={!canEdit}
                          placeholder="—"
                          aria-label={`Score for ${s.first_name} ${s.last_name}`}
                        />
                      </td>
                      <td className="table-cell">{percent === null ? '—' : `${Math.round(percent)}%`}</td>
                      <td className="table-cell font-bold">{grade ?? '—'}</td>
                      <td className="table-cell text-right">
                        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setReportStudent(s)}>
                          {translateCurrent("Report card")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            {canEdit && (
              <div className="flex justify-end border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                <button
                  className="btn-primary"
                  onClick={() => void saveMarks()}
                  disabled={savingMarks || enteredMarkCount > 1000}
                >
                  {savingMarks ? 'Saving...' : 'Save marks'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {dialog}
      <PageHeader
        title="Exams & Marks"
        subtitle={translateCurrent("Create exams and record student marks.")}
        action={
          canEdit ? (
            <button className="btn-primary" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> {translateCurrent("New exam")}
            </button>
          ) : undefined
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} /></div>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8 text-primary-600" />
        </div>
      ) : exams.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FileText className="h-12 w-12" />}
            title={translateCurrent("No exams yet")}
            hint="Create an exam like 'Mid-Term Mathematics' to start recording marks."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {exams.map((e) => (
            <article
              key={e.id}
              className="card p-5 transition-shadow hover:shadow-md"
            >
              <div className="flex items-start justify-between">
                <button
                  type="button"
                  onClick={() => void openExam(e)}
                  className="rounded-lg bg-primary-50 p-2.5 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300"
                  aria-label={`Open exam ${e.name}`}
                >
                  <FileText className="h-5 w-5" />
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => void removeExam(e)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                    aria-label={`Delete exam ${e.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => void openExam(e)}
                className="mt-3 block w-full text-left"
              >
                <p className="font-semibold text-slate-900 dark:text-white">{e.name}</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {examMeta.className(e.class_id)} · {examMeta.subjectName(e.subject_id)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Out of {Number(e.max_marks)}
                  {examMeta.termName(e.term_id) ? ` · ${examMeta.termName(e.term_id)}` : ''}
                  {e.exam_date ? ` · ${e.exam_date}` : ''}
                </p>
              </button>
            </article>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title={translateCurrent("New exam")} onClose={() => setModalOpen(false)}>
        <form onSubmit={createExam} className="space-y-4">
          <Field label={translateCurrent("Exam name")}>
            <input
              className="input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Mid-Term Test"
              required
            />
          </Field>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Class")}>
              <select className="input" value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value })}>
                <option value="">Whole school</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={translateCurrent("Subject")}>
              <select
                className="input"
                value={form.subject_id}
                onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
              >
                <option value="">General</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label={translateCurrent("Term (optional)")}>
              <select className="input" value={form.term_id} onChange={(e) => setForm({ ...form, term_id: e.target.value })}>
                <option value="">{translateCurrent("None")}</option>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={translateCurrent("Date")}>
              <input
                type="date"
                className="input"
                value={form.exam_date}
                onChange={(e) => setForm({ ...form, exam_date: e.target.value })}
              />
            </Field>
          </div>
          <Field label={translateCurrent("Total marks")}>
            <input
              type="number"
              min={1}
              className="input"
              value={form.max_marks}
              onChange={(e) => setForm({ ...form, max_marks: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              {translateCurrent("Cancel")}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create exam'}
            </button>
          </div>
        </form>
      </Modal>

      <ReportCard
        open={reportStudent !== null}
        onClose={() => setReportStudent(null)}
        student={reportStudent}
        school={school}
        classes={classes}
        exams={exams}
      />
    </div>
  );
}
