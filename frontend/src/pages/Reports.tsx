import { useEffect, useMemo, useState } from 'react';
import { Download, FileBarChart, Printer } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { Attendance, Exam, Invoice, Mark, SchoolClass, Student } from '../lib/models';
import { useAuth } from '../lib/auth';
import { EmptyState, ErrorNote, PageHeader, SearchableSelect, Spinner } from '../components/ui';

type ReportKind = 'enrollment' | 'attendance' | 'results' | 'fees';
type ReportRow = Record<string, string | number | null>;
const allowedFinanceRoles = ['school_owner', 'school_admin', 'bursar'];
const inRange = (value: string, from: string, to: string) => (!from || value.slice(0, 10) >= from) && (!to || value.slice(0, 10) <= to);
const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function Reports() {
  const { profile } = useAuth();
  const canSeeFinance = allowedFinanceRoles.includes(profile?.role ?? '');
  const canSeeAcademic = profile?.role !== 'bursar';
  const [kind, setKind] = useState<ReportKind>('enrollment');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [classId, setClassId] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.list.students(), api.list.classes(),
      canSeeAcademic ? api.list.attendanceAll() : Promise.resolve([] as Attendance[]),
      canSeeAcademic ? api.list.exams() : Promise.resolve([] as Exam[]),
      canSeeAcademic ? api.list.marksAll() : Promise.resolve([] as Mark[]),
      canSeeFinance ? api.list.invoicesAll() : Promise.resolve([] as Invoice[]),
    ]).then(([studentRows, classRows, attendanceRows, examRows, markRows, invoiceRows]) => {
      if (!active) return;
      setStudents(studentRows); setClasses(classRows); setAttendance(attendanceRows); setExams(examRows); setMarks(markRows); setInvoices(invoiceRows);
    }).catch((loadError: unknown) => { if (active) setError(errorMessage(loadError, 'Could not load report data.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canSeeFinance, canSeeAcademic]);

  const classNames = useMemo(() => new Map(classes.map((item) => [item.id, item.name])), [classes]);
  const studentNames = useMemo(() => new Map(students.map((item) => [item.id, `${item.first_name} ${item.last_name}`])), [students]);
  const report = useMemo<ReportRow[]>(() => {
    if (kind === 'enrollment') return students.filter((student) => (!classId || student.class_id === classId) && inRange(student.created_at, from, to)).map((student) => ({ 'Admission number': student.admission_no, Student: `${student.first_name} ${student.last_name}`, Class: student.class_id ? classNames.get(student.class_id) ?? '' : '', Status: student.status, 'Registered on': student.created_at.slice(0, 10) }));
    if (kind === 'attendance') return attendance.filter((item) => (!classId || item.class_id === classId) && inRange(item.date, from, to)).map((item) => ({ Date: item.date.slice(0, 10), Student: studentNames.get(item.student_id) ?? 'Student record unavailable', Class: item.class_id ? classNames.get(item.class_id) ?? '' : '', Status: item.status }));
    if (kind === 'results') {
      const examById = new Map(exams.map((item) => [item.id, item]));
      return marks.filter((mark) => { const exam = examById.get(mark.exam_id); const student = students.find((item) => item.id === mark.student_id); return exam && student && (!classId || exam.class_id === classId) && inRange(exam.exam_date ?? exam.created_at, from, to); }).map((mark) => { const exam = examById.get(mark.exam_id)!; return { Date: (exam.exam_date ?? exam.created_at).slice(0, 10), Student: studentNames.get(mark.student_id) ?? '', Class: exam.class_id ? classNames.get(exam.class_id) ?? '' : 'All classes', Exam: exam.name, Score: mark.score, 'Maximum score': exam.max_marks }; });
    }
    const studentClass = new Map(students.map((item) => [item.id, item.class_id]));
    const filtered = invoices.filter((invoice) => (!classId || studentClass.get(invoice.student_id) === classId) && inRange(invoice.created_at, from, to));
    return filtered.map((invoice) => ({ Date: invoice.created_at.slice(0, 10), Student: studentNames.get(invoice.student_id) ?? '', Class: studentClass.get(invoice.student_id) ? classNames.get(studentClass.get(invoice.student_id)!) ?? '' : '', Category: invoice.category, Amount: invoice.total_amount, Paid: invoice.paid_amount, Balance: Number(invoice.total_amount) - Number(invoice.paid_amount), Status: invoice.status }));
  }, [kind, students, attendance, exams, marks, invoices, classId, from, to, classNames, studentNames]);

  const columns = report.length ? Object.keys(report[0]) : [];
  const exportCsv = () => {
    const csv = [columns, ...report.map((row) => columns.map((column) => row[column]))].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `sapsms-${kind}-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };

  return <div className="reports-page"><PageHeader title="Reports and exports" subtitle="Filter school records, review totals, then download a spreadsheet or print the report." action={<div className="flex flex-wrap gap-2"><button className="btn-secondary" onClick={() => window.print()} disabled={!report.length}><Printer className="h-4 w-4" />Print</button><button className="btn-primary" onClick={exportCsv} disabled={!report.length}><Download className="h-4 w-4" />Export CSV</button></div>} />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}
    <section className="card mb-5 grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4"><label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Report<select className="input mt-1.5" value={kind} onChange={(event) => setKind(event.target.value as ReportKind)}><option value="enrollment">Enrollment and student status</option>{canSeeAcademic && <><option value="attendance">Attendance</option><option value="results">Exam results</option></>}{canSeeFinance && <option value="fees">Fees and balances</option>}</select></label><label className="block text-sm font-medium text-slate-700 dark:text-slate-300">From<input className="input mt-1.5" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="block text-sm font-medium text-slate-700 dark:text-slate-300">To<input className="input mt-1.5" type="date" min={from || undefined} value={to} onChange={(event) => setTo(event.target.value)} /></label><label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Class<SearchableSelect className="input mt-1.5" value={classId} options={classes.map((item) => ({ value: item.id, label: item.name }))} emptyLabel="All classes" searchPlaceholder="Search classes" onChange={setClassId} /></label></section>
    {loading ? <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary-600" /></div> : report.length ? <section className="card overflow-hidden"><div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><div><h2 className="font-semibold text-slate-900 dark:text-white">{kind === 'enrollment' ? 'Enrollment and status' : kind === 'attendance' ? 'Attendance register' : kind === 'results' ? 'Exam results' : 'Fees and balances'}</h2><p className="mt-1 text-sm text-slate-500">{report.length.toLocaleString()} records</p></div><FileBarChart className="h-5 w-5 text-primary-700" /></div><div className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800"><thead className="bg-slate-50 dark:bg-slate-800/60"><tr>{columns.map((column) => <th className="table-head" key={column}>{column}</th>)}</tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">{report.slice(0, 500).map((row, index) => <tr key={index}>{columns.map((column) => <td className="table-cell" key={column}>{row[column] ?? '—'}</td>)}</tr>)}</tbody></table></div>{report.length > 500 && <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">Showing the first 500 rows here. CSV export includes all {report.length.toLocaleString()} matching records.</p>}</section> : <div className="card"><EmptyState title="No matching records" hint="Change the dates or class filter to see other records." /></div>}
    <style>{'@media print { body * { visibility: hidden; } .reports-page, .reports-page * { visibility: visible; } .reports-page { position: absolute; inset: 0; width: 100%; } button, select, input { display: none !important; } }'}</style>
  </div>;
}
