import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Check } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { ResourcePage } from '../lib/api';
import type { Attendance, SchoolClass, Student } from '../lib/models';
import { useAuth } from '../lib/auth';
import { PageHeader, SearchableSelect, Spinner, ErrorNote, EmptyState } from '../components/ui';
import { dateInTimeZone } from '../lib/dates';
import { translateCurrent } from '../lib/translations';

type MarkValue = Attendance['status'];
const pageSize = 1000;

async function loadAllPages<T>(loadPage: (page: number) => Promise<ResourcePage<T>>) {
  const items: T[] = [];
  let page = 1;
  let total = 0;
  do {
    const result = await loadPage(page);
    items.push(...result.items);
    total = result.total;
    if (result.items.length === 0) break;
    page += 1;
  } while (items.length < total);
  return items;
}

const statusOptions: { value: MarkValue; label: string; activeClass: string }[] = [
  { value: 'present', label: 'P', activeClass: 'bg-emerald-500 text-white' },
  { value: 'absent', label: 'A', activeClass: 'bg-red-500 text-white' },
  { value: 'late', label: 'L', activeClass: 'bg-amber-500 text-white' },
  { value: 'excused', label: 'E', activeClass: 'bg-sky-500 text-white' },
];
const maxRegisterSize = 1000;

export default function AttendancePage() {
  const { school, profile } = useAuth();
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(() => dateInTimeZone(school?.timezone ?? 'UTC'));
  const [marks, setMarks] = useState<Record<string, MarkValue>>({});
  const [loading, setLoading] = useState(true);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const canMark =
    profile?.role === 'school_owner' ||
    profile?.role === 'school_admin' ||
    profile?.role === 'headteacher' ||
    profile?.role === 'teacher';

  useEffect(() => {
    if (!school) return;
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const classList = await api.list.classes();
        if (!active) return;
        setClasses(classList);
        setClassId((previous) =>
          classList.some((schoolClass) => schoolClass.id === previous)
            ? previous
            : classList[0]?.id ?? ''
        );
      } catch (err) {
        if (active) setError(errorMessage(err, 'Could not load attendance data.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [school]);

  useEffect(() => {
    if (!school || !classId) {
      setStudents([]);
      setMarks({});
      setRosterLoading(false);
      setRegisterLoading(false);
      return;
    }
    let active = true;
    setRosterLoading(true);
    setStudents([]);
    setError(null);
    api.list.studentsPage({
      class_id: classId,
      status: 'active',
      sort: 'first_name',
      direction: 'asc',
      page: 1,
      limit: pageSize,
    })
      .then(async (firstPage) => {
        const result = [...firstPage.items];
        for (let page = 2; result.length < firstPage.total; page += 1) {
          const next = await api.list.studentsPage({
            class_id: classId,
            status: 'active',
            sort: 'first_name',
            direction: 'asc',
            page,
            limit: pageSize,
          });
          if (next.items.length === 0) break;
          result.push(...next.items);
        }
        if (active) setStudents(result);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err, 'Could not load the class register.'));
      })
      .finally(() => {
        if (active) setRosterLoading(false);
      });
    return () => {
      active = false;
    };
  }, [school, classId]);

  useEffect(() => {
    if (!school || !classId || !date) return;
    let active = true;
    setRegisterLoading(true);
    setMarks({});
    setSaved(false);
    (async () => {
      try {
        const data = await loadAllPages((page) =>
          api.list.attendancePage({ date, class_id: classId, page, limit: pageSize })
        );
        const next: Record<string, MarkValue> = {};
        for (const row of data) next[row.student_id] = row.status;
        if (active) setMarks(next);
      } catch (err) {
        if (active) setError(errorMessage(err, 'Could not load the register.'));
      } finally {
        if (active) setRegisterLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [school, classId, date]);

  useEffect(() => {
    if (school?.timezone) setDate(dateInTimeZone(school.timezone));
  }, [school?.timezone]);

  const classStudents = useMemo(() => students.filter((s) => s.class_id === classId), [students, classId]);
  const markedCount = classStudents.filter((student) => marks[student.id] !== undefined).length;

  const mark = (studentId: string, status: MarkValue) => {
    setMarks((m) => ({ ...m, [studentId]: status }));
    setSaved(false);
  };

  const markAllPresent = () => {
    const next: Record<string, MarkValue> = {};
    for (const s of classStudents) next[s.id] = 'present';
    setMarks(next);
    setSaved(false);
  };

  const save = async () => {
    if (
      !school ||
      !profile ||
      markedCount !== classStudents.length ||
      classStudents.length > maxRegisterSize ||
      rosterLoading ||
      registerLoading
    ) return;
    setSaving(true);
    setError(null);
    const rows = classStudents.flatMap((student) => {
      const status = marks[student.id];
      return status ? [{ student_id: student.id, status }] : [];
    });
    try {
      await api.saveAttendance(classId, date, rows);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, 'Could not save attendance.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-8 w-8 text-primary-600" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Attendance" subtitle={translateCurrent("Take the daily register for each class.")} />

      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {classStudents.length > maxRegisterSize && (
        <div className="mb-4">
          <ErrorNote message="This class has more than 1,000 students. Split the register into smaller classes before recording attendance." />
        </div>
      )}

      <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="attendance-class" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{translateCurrent("Class")}</label>
          <SearchableSelect
            id="attendance-class"
            className="input"
            value={classId}
            options={classes.map((item) => ({ value: item.id, label: item.name }))}
            searchPlaceholder="Search classes"
            onChange={setClassId}
          />
        </div>
        <div>
          <label htmlFor="attendance-date" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{translateCurrent("Date")}</label>
          <input id="attendance-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {canMark && classStudents.length > 0 && (
          <button className="btn-secondary" onClick={markAllPresent} disabled={rosterLoading || registerLoading}>
            <Check className="h-4 w-4" /> {translateCurrent("All present")}
          </button>
        )}
      </div>

      {classes.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ClipboardCheck className="h-12 w-12" />}
            title={translateCurrent("No classes yet")}
            hint="Create a class first, then take attendance for it here."
          />
        </div>
      ) : rosterLoading ? (
        <div className="card flex justify-center py-14"><Spinner /></div>
      ) : classStudents.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ClipboardCheck className="h-12 w-12" />}
            title={translateCurrent("No students in this class")}
            hint="Assign students to this class on the Students page first."
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className="table-head">{translateCurrent("Student")}</th>
                {canMark && (
                  <th className="table-head text-right">
                    <span className="mr-2 text-xs normal-case text-slate-400">P=Present A=Absent L=Late E=Excused</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {classStudents.map((s) => (
                <tr key={s.id}>
                  <td className="table-cell">
                    <p className="font-medium text-slate-900 dark:text-white">
                      {s.first_name} {s.last_name}
                    </p>
                    <p className="text-xs text-slate-400">{s.admission_no ?? ''}</p>
                  </td>
                  {canMark && (
                    <td className="table-cell">
                      <div className="flex justify-end gap-1.5">
                        {statusOptions.map((opt) => {
                          const active = marks[s.id] === opt.value;
                          return (
                            <button
                              key={opt.value}
                              onClick={() => mark(s.id, opt.value)}
                              className={`h-8 w-8 rounded-lg text-xs font-bold transition-colors ${
                                active ? opt.activeClass : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                              }`}
                              aria-label={`${opt.value} for ${s.first_name} ${s.last_name}`}
                              aria-pressed={active}
                              disabled={registerLoading}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {canMark && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 dark:border-slate-800">
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {markedCount} of {classStudents.length} marked
              </span>
              <div className="flex items-center gap-3">
                {saved && (
                  <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400">{translateCurrent("Register saved")}</span>
                )}
                <button
                  className="btn-primary"
                  onClick={() => void save()}
                  disabled={
                    saving ||
                    rosterLoading ||
                    registerLoading ||
                    markedCount !== classStudents.length ||
                    classStudents.length > maxRegisterSize
                  }
                >
                  {saving ? 'Saving...' : 'Save register'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
