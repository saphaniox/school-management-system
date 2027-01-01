import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, CirclePlus, RotateCcw, Search } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { LibraryBook, LibraryLoan, Student } from '../lib/models';
import { EmptyState, ErrorNote, Field, PageHeader, SearchableSelect, Spinner } from '../components/ui';

const blankBook = { title: '', author: '', isbn: '', publisher: '', category: '', published_year: '', shelf_location: '', total_copies: '1' };
const today = new Date().toISOString().slice(0, 10);

export default function Library() {
  const { profile } = useAuth();
  const canManage = ['school_owner', 'school_admin', 'headteacher'].includes(profile?.role ?? '');
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'checked_out' | 'overdue' | 'returned'>('all');
  const [showBookForm, setShowBookForm] = useState(false);
  const [bookForm, setBookForm] = useState(blankBook);
  const [issueBookId, setIssueBookId] = useState('');
  const [issueStudentId, setIssueStudentId] = useState('');
  const [dueDate, setDueDate] = useState(() => { const date = new Date(); date.setDate(date.getDate() + 14); return date.toISOString().slice(0, 10); });
  const [busy, setBusy] = useState(false);
  const reload = async () => {
    const [nextBooks, nextLoans, nextStudents] = await Promise.all([
      api.library.books({ search }), api.library.loans({ search, status }), api.list.students({ status: 'active' }),
    ]);
    setBooks(nextBooks); setLoans(nextLoans); setStudents(nextStudents);
  };
  useEffect(() => { let mounted = true; setLoading(true); Promise.all([
    api.library.books(), api.library.loans(), api.list.students({ status: 'active' }),
  ]).then(([bookRows, loanRows, studentRows]) => { if (mounted) { setBooks(bookRows); setLoans(loanRows); setStudents(studentRows); } })
    .catch((loadError: unknown) => { if (mounted) setError(errorMessage(loadError, 'Could not load library records.')); })
    .finally(() => { if (mounted) setLoading(false); }); return () => { mounted = false; }; }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void Promise.all([api.library.books({ search }), api.library.loans({ search, status })]).then(([b, l]) => { setBooks(b); setLoans(l); }).catch((e: unknown) => setError(errorMessage(e))); }, 220); return () => window.clearTimeout(timer); }, [search, status]);
  const activeBooks = useMemo(() => books.filter((book) => book.is_active && book.available_copies > 0), [books]);
  const saveBook = async (event: React.FormEvent) => { event.preventDefault(); setBusy(true); setError(null); try { await api.library.createBook({ ...bookForm, published_year: bookForm.published_year ? Number(bookForm.published_year) : null, total_copies: Number(bookForm.total_copies) }); setBookForm(blankBook); setShowBookForm(false); await reload(); } catch (e) { setError(errorMessage(e, 'Could not save book.')); } finally { setBusy(false); } };
  const checkout = async (event: React.FormEvent) => { event.preventDefault(); setBusy(true); setError(null); try { await api.library.checkout({ book_id: issueBookId, student_id: issueStudentId, due_date: dueDate }); setIssueBookId(''); setIssueStudentId(''); await reload(); } catch (e) { setError(errorMessage(e, 'Could not check out book.')); } finally { setBusy(false); } };
  const returnBook = async (loan: LibraryLoan) => { setBusy(true); setError(null); try { await api.library.returnBook(loan.id); await reload(); } catch (e) { setError(errorMessage(e, 'Could not record return.')); } finally { setBusy(false); } };
  const updateField = (key: keyof typeof blankBook, value: string) => setBookForm((previous) => ({ ...previous, [key]: value }));

  return <div>
    <PageHeader title="Library" subtitle="Manage the book catalog, checkouts, returns, and overdue loans." />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}
    <div className="mb-5 grid gap-3 sm:grid-cols-3">
      <div className="card p-4"><p className="text-sm text-slate-500">Catalog titles</p><p className="mt-1 text-2xl font-semibold">{books.length}</p></div>
      <div className="card p-4"><p className="text-sm text-slate-500">Currently checked out</p><p className="mt-1 text-2xl font-semibold">{loans.filter((loan) => loan.status !== 'returned').length}</p></div>
      <div className="card p-4"><p className="text-sm text-slate-500">Overdue</p><p className="mt-1 text-2xl font-semibold text-red-700">{loans.filter((loan) => loan.status === 'overdue').length}</p></div>
    </div>
    {canManage && <div className="mb-5 grid gap-5 xl:grid-cols-2">
      <form className="card space-y-4 p-5" onSubmit={(event) => void checkout(event)}><div><h2 className="font-semibold">Check out a book</h2><p className="mt-1 text-sm text-slate-500">Only active students and available copies can be selected.</p></div>
        <Field label="Book"><SearchableSelect className="input" value={issueBookId} options={[{ value: '', label: 'Select an available book' }, ...activeBooks.map((book) => ({ value: book.id, label: `${book.title} · ${book.available_copies} available` }))]} onChange={setIssueBookId} /></Field>
        <Field label="Student"><SearchableSelect className="input" value={issueStudentId} options={[{ value: '', label: 'Select a student' }, ...students.map((student) => ({ value: student.id, label: `${student.first_name} ${student.last_name}${student.admission_no ? ` · ${student.admission_no}` : ''}` }))]} onChange={setIssueStudentId} /></Field>
        <Field label="Due date"><input className="input" type="date" min={today} required value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></Field>
        <button className="btn-primary" disabled={busy || !issueBookId || !issueStudentId}>{busy ? <Spinner /> : <Check className="h-4 w-4" />}Record checkout</button>
      </form>
      <section className="card p-5"><div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-semibold">Book catalog</h2><p className="mt-1 text-sm text-slate-500">Add books and set the number of copies held by the school.</p></div><button className="btn-secondary" onClick={() => setShowBookForm(!showBookForm)}>{showBookForm ? 'Close' : <><CirclePlus className="h-4 w-4" />Add book</>}</button></div>
        {showBookForm && <form className="space-y-3" onSubmit={(event) => void saveBook(event)}><div className="grid gap-3 sm:grid-cols-2">{([['title', 'Title'], ['author', 'Author'], ['isbn', 'ISBN'], ['publisher', 'Publisher'], ['category', 'Category'], ['shelf_location', 'Shelf location'], ['published_year', 'Published year'], ['total_copies', 'Copies']] as const).map(([key, label]) => <Field key={key} label={label}><input className="input" required={key === 'title' || key === 'author' || key === 'total_copies'} type={key === 'published_year' || key === 'total_copies' ? 'number' : 'text'} min={key === 'published_year' ? 1000 : key === 'total_copies' ? 1 : undefined} value={bookForm[key]} onChange={(event) => updateField(key, event.target.value)} /></Field>)}</div><button className="btn-primary" disabled={busy}>{busy ? <Spinner /> : null}Save book</button></form>}
      </section>
    </div>}
    <section className="card overflow-hidden"><div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><input className="input pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search books and student loans" /></div><select className="input sm:w-48" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}><option value="all">All loans</option><option value="checked_out">Checked out</option><option value="overdue">Overdue</option><option value="returned">Returned</option></select></div>
      {loading ? <div className="flex justify-center py-14"><Spinner className="h-8 w-8 text-primary-600" /></div> : <div className="grid gap-5 p-4 lg:grid-cols-2"><div><h2 className="mb-3 flex items-center gap-2 font-semibold"><BookOpen className="h-4 w-4" />Catalog</h2>{books.length ? <div className="space-y-2">{books.map((book) => <article key={book.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"><div className="flex justify-between gap-3"><div className="min-w-0"><p className="truncate font-medium">{book.title}</p><p className="text-sm text-slate-500">{book.author}{book.category ? ` · ${book.category}` : ''}</p>{book.isbn && <p className="text-xs text-slate-500">ISBN {book.isbn}</p>}</div><div className="shrink-0 text-right text-sm"><p>{book.available_copies} available</p><p className="text-slate-500">{book.checked_out} out / {book.total_copies}</p>{canManage && <button className="mt-1 text-xs font-medium text-primary-700" onClick={async () => { const total = window.prompt('Total copies in the catalog', String(book.total_copies)); if (total === null) return; const count = Number(total); if (!Number.isInteger(count) || count < book.checked_out || count < 1) { setError('Copies must be a whole number and cannot be fewer than checked out copies.'); return; } try { await api.library.updateBook(book.id, { total_copies: count }); await reload(); } catch (e) { setError(errorMessage(e)); } }}>Edit copies</button>}</div></div></article>)}</div> : <EmptyState icon={<BookOpen className="h-9 w-9" />} title="No books found" hint="Add books to start tracking your school library." />}</div>
        <div><h2 className="mb-3 font-semibold">Loans</h2>{loans.length ? <div className="space-y-2">{loans.map((loan) => <article key={loan.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium">{loan.book_title}</p><p className="text-sm text-slate-600 dark:text-slate-300">{loan.student_name}{loan.admission_no ? ` · ${loan.admission_no}` : ''}</p><p className={`mt-1 text-xs ${loan.status === 'overdue' ? 'font-semibold text-red-700' : 'text-slate-500'}`}>{loan.status === 'returned' ? `Returned ${new Date(loan.returned_at ?? loan.due_date).toLocaleDateString()}` : `${loan.status === 'overdue' ? 'Overdue · ' : 'Due · '}${new Date(`${loan.due_date}T00:00:00`).toLocaleDateString()}`}</p></div>{canManage && loan.status !== 'returned' && <button className="btn-secondary shrink-0" disabled={busy} onClick={() => void returnBook(loan)}><RotateCcw className="h-4 w-4" />Return</button>}</div></article>)}</div> : <EmptyState title="No matching loans" hint="Checkouts will appear here once a book is issued." />}</div></div>}
    </section>
  </div>;
}
