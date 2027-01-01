import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CircleHelp, Search, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import { ThemeToggle } from '../components/ui';

type Guide = {
  title: string;
  group: string;
  summary: string;
  steps: string[];
  note?: string;
  keywords: string;
};

const guides: Guide[] = [
  {
    title: 'Manage the school library', group: 'Academic records',
    summary: 'Keep a catalog of books and record which active students have borrowed them.',
    steps: ['Open Library from the school navigation.', 'Choose Add book and enter its title, author, and number of copies. ISBN, category, and shelf location help staff find items.', 'Owners and admins can set the borrowing period, renewals, daily overdue fine, and borrowing limit per student.', 'Staff can check out an available book to an active student. When it comes back, choose Return. Use the status filter to find current, past-due, and returned books.', 'Families can browse the catalog in the family portal and reserve a title for a linked student. Staff can renew an eligible checkout or record a fine payment.'],
    note: 'Only owners, admins, and the headteacher can add books, check items out, or process returns. Teachers and bursars can view records; bursars can record library fine payments.', keywords: 'library books catalog copies borrow checkout return due overdue student reservation renewal fine',
  },
  {
    title: 'Review an admission and enroll a student', group: 'Student records',
    summary: 'Keep an applicant’s details, decision, supporting documents, and enrolled student record together.',
    steps: ['Open Admissions and add an application with the applicant and guardian details.', 'Attach supporting PDFs or images to the application and add a clear review note.', 'Change the status as the application is reviewed. Use Accepted before choosing Enroll.', 'Enrollment creates a student record and adds the admission event to the student’s history. The application remains linked to that record.'],
    note: 'Admissions are currently entered by school directors, admins, or the headteacher. Public application forms are not available yet.', keywords: 'admissions application applicant review documents accept enroll',
  },
  {
    title: 'Promote students or record graduation', group: 'Student records',
    summary: 'Move a selected group of active students to another class or mark them as graduated.',
    steps: ['Open Promotion and graduation.', 'Choose the current class or search for students, then select the records to update.', 'Choose a destination class and select Promote, or choose Graduate selected.', 'The app records class and status changes in each student’s history and keeps the student’s previous school records.'],
    note: 'Confirm the selected students and destination before submitting a batch change.', keywords: 'promotion promote students class graduation batch progression',
  },
  {
    title: 'Message a family or the school', group: 'Communication',
    summary: 'Send a private message about an active student to a linked family account or an authorized school staff member.',
    steps: ['Open Family messages, or School messages from the family portal.', 'Choose the student and the account you want to contact.', 'Write the message and send it. Messages are visible to their sender and recipient.', 'Keep messages about school matters. Do not send passwords or account recovery links.'],
    note: 'Family accounts can only message about students linked to their account. Teachers can message only about students in their assigned classes.', keywords: 'family communication message parent teacher school student',
  },
  {
    title: 'Follow a student from admission to leaving school', group: 'Student records',
    summary: 'Student history keeps the main school record and activity together from registration through graduation, transfer, or withdrawal.',
    steps: ['Add the student from Students. The app records the admission event and registration date.', 'Assign or change the student’s class as they progress. Class changes are added to their history.', 'Record attendance, marks, fee statements, and payments in the usual pages. These records stay attached to the student.', 'Open the history icon on the Students page to review their timeline and current status.', 'For a student who leaves, choose Withdraw student or update the status to Transferred or Graduated. The app keeps prior school records.'],
    note: 'Withdrawal no longer deletes the student’s attendance, results, or financial records. Earlier records receive a baseline timeline entry when lifecycle tracking is first enabled.', keywords: 'student admit admission history lifecycle graduate leave transfer withdrawn class attendance marks fees',
  },
  {
    title: 'Use the calendar, timetable, and reports', group: 'Academic records',
    summary: 'These pages bring dates and school records into one place for planning and review.',
    steps: ['Open Academic calendar to see term boundaries, exam dates, school events, holidays, and closures.', 'School directors, admins, and the headteacher can add events. Use a class selection when the event applies to one class.', 'Open Class timetable to add lesson times, subjects, teachers, and rooms. Conflicting class or teacher times are rejected.', 'Open Reports and exports, select a report, then use date and class filters.', 'Export matching rows to CSV for a spreadsheet or use Print to prepare a paper copy.'],
    note: 'Report choices follow your account permissions. Finance reports are available to owners, admins, and bursars.', keywords: 'calendar timetable schedule report export csv print exams holidays class room teacher',
  },
  {
    title: 'Send and follow up on a support request', group: 'Account access',
    summary: 'Signed-in school, parent, and student accounts can contact Sapsms support and see replies in the app.',
    steps: ['Open Support requests from the school app or family portal.', 'Choose a category, write a clear subject, and describe what happened.', 'Check the request later for the support team’s reply. You can continue the conversation until it is resolved.', 'School directors, admins, and the headteacher can see requests submitted by accounts in their school. Other users see their own requests.'],
    note: 'Do not include passwords, reset links, or sensitive student information in support messages. For student record changes, contact your school administrator.', keywords: 'support request issue help reply status ticket sapsms',
  },
  {
    title: 'Create a school account and get started', group: 'Getting started',
    summary: 'The person who registers the school becomes its first school director. Keep the school sign-in code from the welcome email; every school account uses it at sign-in.',
    steps: ['Choose Register your school on the homepage and enter the school and owner details.', 'After registration, use the school code, owner email, and password to sign in.', 'Open Settings to check the school name, logo, country, currency, time zone, language, and grading scale.', 'Add academic terms, classes, subjects, students, and staff. You can add these in the order that suits your school.'],
    note: 'A school code identifies the school at sign-in. It is not a password, so do not treat it as secret.', keywords: 'signup register school director owner setup code account',
  },
  {
    title: 'Sign in, reset a password, or accept an invitation', group: 'Account access',
    summary: 'School staff, parents, and students use the school sign-in page. A school code is required for school accounts.',
    steps: ['Enter the school code, email address, and password on the school sign-in page.', 'If you forgot your password, choose Forgot password and request a reset using your school code and account email.', 'Open the reset email and follow its one-time link. Reset links expire after 30 minutes.', 'For a new staff or family portal account, use the one-time invitation link sent by email. Invitation links expire after 48 hours. Ask a school administrator for a new link if it has expired.'],
    note: 'Sapsms staff will not ask you to send your password or a reset link by email or chat.', keywords: 'login sign in forgot password reset invitation access',
  },
  {
    title: 'Understand roles and access', group: 'Accounts and permissions',
    summary: 'Each account gets access based on its role. Your school administrator can explain or change school access.',
    steps: ['School director: manages the school workspace and has broad access to school administration.', 'School admin: manages school settings and day-to-day administration.', 'Headteacher: works with academic records, attendance, exams, and school announcements.', 'Teacher: works with teaching records and assigned classes. Access to classes is limited by the school’s setup.', 'Bursar: works with fees, invoices, and payments.', 'Parent or guardian: sees school records for the student or students linked by the school.', 'Student: sees the school information shared with their own student account.'],
    note: 'Some actions are limited to school directors or school admins. If a page or action is missing, ask your school administrator to review your role.', keywords: 'roles permissions director owner admin headteacher teacher bursar parent student',
  },
  {
    title: 'Add students and set up family portal access', group: 'Students and families',
    summary: 'Student records are managed by authorised school staff. A parent or student account must be linked by the school before it can see records.',
    steps: ['Open Students and choose Add student. Enter the details your school needs and select the class when it is available.', 'To invite a family member, use the family portal access control on the student record.', 'Choose Parent or guardian or Student, then enter the person’s name and email. For a parent, also enter their relationship to the student and confirm that sharing is authorised.', 'A new account receives a one-time email invitation. If that email already has a portal account, the school can link it to another student without changing the password.', 'After setup, the parent or student signs in with the school code, invited email, and password.'],
    note: 'Only share a student’s information with a parent or guardian when the school has confirmed it is authorised to do so.', keywords: 'students family parent guardian invite portal link children',
  },
  {
    title: 'Set up classes, subjects, and academic terms', group: 'Teaching and academics',
    summary: 'Classes and subjects organise teaching records. Academic terms give exams and fee items a school period to refer to.',
    steps: ['Open Classes & Subjects to add the classes and subjects used by your school.', 'Open Academic Terms to add term names and their start and end dates.', 'Mark the current term so it is clear which period is active.', 'Assign students and teaching staff to the appropriate classes using the relevant screens.'],
    note: 'A school director, school admin, or headteacher can manage academic terms. School permissions apply to other setup areas.', keywords: 'classes subjects terms term dates current academic setup',
  },
  {
    title: 'Record attendance and exam results', group: 'Teaching and academics',
    summary: 'Attendance and assessment records are entered by school staff with the appropriate access.',
    steps: ['Open Attendance, choose a class and date, and record each student’s status.', 'Open Exams to set up an assessment and its schedule.', 'Enter marks for the students and review the grading scale configured in school Settings.', 'Use the school dashboard and exam views to review the information entered.'],
    note: 'Check the class, date, and student before saving a record. Contact a school administrator if a student or class is missing.', keywords: 'attendance absent late exam marks grades results assessment',
  },
  {
    title: 'Manage fees, invoices, and payments', group: 'Fees and payments',
    summary: 'The Fees area keeps fee items, invoices, payment records, and balances together for authorised school staff.',
    steps: ['If your school applies tax, add the required tax rate in Settings first.', 'Create fee items for the charges your school uses, and select a class or term when it applies.', 'Create an invoice for a student and check the amount and currency before saving.', 'When payment is received, open the invoice and record the amount, method, and reference if available.', 'Review the fee report to compare invoiced amounts, recorded payments, and remaining balances.'],
    note: 'Sapsms records payment information; it does not move money or verify a bank transfer. Check payment evidence using your school’s normal process.', keywords: 'fees invoice payment balance receipt bursar currency report',
  },
  {
    title: 'Invite staff and manage their sign-in', group: 'Accounts and permissions',
    summary: 'Give each staff member a separate account so their activity and access remain tied to them.',
    steps: ['Open Staff and add or select the staff member.', 'Choose Create login and assign the role that fits their duties.', 'Send a one-time setup link by email, or set a temporary password and ask the staff member to change it at first sign-in.', 'The setup link expires after 48 hours. Resend an invitation if it expires.'],
    note: 'Never send a temporary password in email or chat. Share it privately and ask the staff member to change it immediately.', keywords: 'staff invite login account teacher permissions role temporary password',
  },
  {
    title: 'Post an announcement', group: 'Communication',
    summary: 'Announcements let authorised school leaders share updates with people who use the school workspace.',
    steps: ['Open Announcements and choose the control to create an announcement.', 'Write a clear title and message. Pin it when it should stay prominent.', 'Review the message before saving. School directors, school admins, and headteachers can post announcements.'],
    keywords: 'announcements communicate message pin school update',
  },
  {
    title: 'Set your school name, logo, and preferences', group: 'School setup',
    summary: 'School directors and school admins can keep the workspace details current in Settings.',
    steps: ['Open Settings and update the school name, short name, contact information, and address.', 'Upload a school logo. The school logo appears in school headers; if no logo is set, the Sapsms app mark is used.', 'Check the country, currency, time zone, week start day, and grading scale before entering financial and academic records.', 'Choose your preferred language. The appearance control in the header switches between light and dark mode.'],
    keywords: 'settings logo branding currency language country timezone dark light',
  },
  {
    title: 'Turn browser notifications on or off', group: 'Notifications',
    summary: 'Web push is optional and controlled per browser or device. A user must allow notifications in the browser first.',
    steps: ['While signed in, open Notifications and choose Enable notifications.', 'When the browser asks, allow notifications for the Sapsms site.', 'To stop notifications, return to Notifications and choose Turn off notifications, or change the site permission in browser settings.', 'Visitors can choose Enable notifications or Not now in the homepage prompt. If you enable them, you can change Sapsms notification permission in your browser settings.'],
    note: 'Push requires HTTPS and a supported browser. Browser and device settings can delay or block delivery.', keywords: 'push web notifications permission browser device visitor',
  },
  {
    title: 'Subscribe to the Sapsms newsletter', group: 'Notifications',
    summary: 'The newsletter is optional and separate from school account emails. It shares occasional Sapsms product news and practical school management updates.',
    steps: ['On the homepage, find the Sapsms newsletter in the footer.', 'Enter your email address and select the consent checkbox before choosing Subscribe.', 'Open the confirmation email and choose Confirm subscription. The address is not added to the mailing list until you confirm.', 'To stop future newsletter emails, open the unsubscribe link in any issue and confirm the request.'],
    note: 'Newsletter signup is available after the Sapsms email provider has been configured.', keywords: 'newsletter subscribe email confirm unsubscribe product updates visitor',
  },
  {
    title: 'Download school data and review activity', group: 'Reports and overview',
    summary: 'School directors and school admins can download readable table files or a complete JSON copy of school records and review recent account activity.',
    steps: ['Open School data & activity from the school navigation.', 'Choose Download table bundle to get one CSV file per data table, or Download JSON backup for the complete data export.', 'Keep the file in a private, approved location. It can contain student, staff, academic, financial, account, and activity information.', 'Review Recent activity to see recorded changes, the account involved, and the time of the event. Activity older than 90 days is automatically deleted; Clear activity removes the history immediately.'],
    keywords: 'export download csv zip table spreadsheet json backup audit recent activity records retention clear',
  },
  {
    title: 'Use Sapsms on a phone or tablet', group: 'Getting started',
    summary: 'Sapsms pages adjust to phone, tablet, and desktop screens. You can use the browser or install the site when your browser offers that option.',
    steps: ['Open your school’s Sapsms website over HTTPS in a supported, up-to-date browser.', 'Sign in with your usual school code and account details.', 'Use the browser’s install or add-to-home-screen option if you want an app-style shortcut.', 'For browser notifications, open Notifications and grant permission when asked.'],
    note: 'The browser controls installation and notification availability. Native Android app notifications are not part of this web app.', keywords: 'mobile phone tablet responsive install pwa android iphone browser',
  },
  {
    title: 'Protect school records and uploaded files', group: 'Privacy and security',
    summary: 'Each school has a separate database. Within a school, role permissions control who can use different records and actions.',
    steps: ['Use a separate account for each person instead of sharing sign-in details.', 'Give staff only the role and access they need for their work.', 'Use school and student information only for authorised school purposes.', 'Keep school exports and downloaded files in an approved, private location.', 'Report an unexpected sign-in or account change to your school administrator.'],
    note: 'For a correction, access request, or student record question, contact the school that manages the record. Read the privacy notice for more information.', keywords: 'security privacy isolation files uploads access permissions data',
  },
  {
    title: 'Use the dashboard to follow school activity', group: 'Reports and overview',
    summary: 'The dashboard brings key school totals and recent activity into one place. What is visible depends on your role.',
    steps: ['Open Dashboard after signing in to review the available school summary.', 'Use the relevant section to follow up: Students for enrolment, Attendance for daily records, Exams for academic progress, and Fees for balances and payments.', 'Use school reports and records for details. A dashboard total is a summary, so check the underlying record before acting on an exception.'],
    keywords: 'dashboard analytics reports overview attendance fees students exams',
  },
  {
    title: 'Platform administrator guide', group: 'Platform administration',
    summary: 'The platform console is separate from school sign-in. It is used by platform administrators to operate Sapsms across schools.',
    steps: ['Open the platform sign-in page at /platform/login and use your platform administrator account.', 'Review the platform overview and school list to follow service activity and account status.', 'Use Email delivery to select the provider and fallback used by the app. Providers must first be configured on the backend.', 'Use Web push to select a template, edit the message, choose an audience, review it, and send to opted-in browsers.', 'Use Newsletter to review confirmed subscribers and send a product update. Each issue includes an unsubscribe link.', 'Use Admin accounts to manage platform administrators and Audit log to review platform actions.'],
    note: 'Platform access is for Saptech UG staff. It does not grant permission to browse school student records.', keywords: 'platform superadmin platform admin providers resend brevo email push newsletter audit schools',
  },
  {
    title: 'Help with Sapsms and platform administration', group: 'Support',
    summary: 'School administrators manage school records and accounts. Platform administration is reserved for Sapsms platform administrators.',
    steps: ['For student records, school codes, family access, school settings, or staff roles, contact your school director or school admin.', 'For a reset link, use Forgot password on the sign-in screen. Check spam or junk if the email does not arrive.', 'For an expired invitation, ask the school administrator to send another one.', 'For a technical issue, include the school name, what page you were using, and the time it happened. Do not include a password, reset link, or sensitive student information in an email.'],
    note: 'For Sapsms service help, visit the Saptech UG website. Sapsms is a product of Saptech UG.', keywords: 'support platform superadmin help problems contact',
  },
];

const groups = ['All topics', ...Array.from(new Set(guides.map((guide) => guide.group)))];

export default function HelpPage() {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('All topics');
  const visibleGuides = useMemo(() => {
    const query = search.trim().toLowerCase();
    return guides.filter((guide) => (group === 'All topics' || guide.group === group)
      && (!query || `${guide.title} ${guide.group} ${guide.summary} ${guide.steps.join(' ')} ${guide.keywords}`.toLowerCase().includes(query)));
  }, [group, search]);

  return <main className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold"><span className="grid h-9 w-9 place-items-center rounded-lg bg-white p-0.5"><BrandMark className="h-full w-full" /></span>Sapsms help</Link>
        <div className="flex items-center gap-2"><Link to="/support" className="hidden text-sm font-medium text-slate-600 hover:text-primary-800 dark:text-slate-300 dark:hover:text-primary-300 sm:inline">Contact support</Link><ThemeToggle /></div>
      </div>
    </header>

    <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-primary-700 dark:text-primary-300"><ArrowLeft className="h-4 w-4" />Back to Sapsms</Link>
        <p className="mt-7 text-xs font-bold uppercase tracking-[.16em] text-primary-800 dark:text-primary-300">Help and documentation</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Find your way around Sapsms.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-300">Clear instructions for setting up a school, working with records, managing access, and helping families use their portal.</p>
        <label className="relative mt-6 block max-w-2xl">
          <span className="sr-only">Search help topics</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-10" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search topics, for example: invite a parent" />
        </label>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Filter help topics">
          {groups.map((item) => <button key={item} type="button" onClick={() => setGroup(item)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${group === item ? 'border-primary-800 bg-primary-800 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-primary-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>{item}</button>)}
        </div>
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="mb-5 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><BookOpen className="h-4 w-4" />{visibleGuides.length} {visibleGuides.length === 1 ? 'guide' : 'guides'}</div>
      {visibleGuides.length ? <div className="grid gap-4 lg:grid-cols-2">{visibleGuides.map((guide) => <article key={guide.title} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary-800 dark:text-primary-300">{guide.group}</p>
        <h2 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{guide.title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{guide.summary}</p>
        <ol className="mt-4 space-y-2.5">{guide.steps.map((step, index) => <li key={step} className="flex gap-3 text-sm leading-6 text-slate-600 dark:text-slate-300"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{index + 1}</span><span>{step}</span></li>)}</ol>
        {guide.note && <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">{guide.note}</p>}
      </article>)}</div> : <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900"><CircleHelp className="mx-auto h-7 w-7 text-slate-400" /><h2 className="mt-3 font-semibold">No matching guides</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Try another word or choose All topics.</p><button type="button" onClick={() => { setSearch(''); setGroup('All topics'); }} className="mt-4 text-sm font-semibold text-primary-800 hover:underline dark:text-primary-300">Clear search</button></div>}
    </section>

    <section className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary-700 dark:text-primary-300" /><div><h2 className="text-sm font-semibold">Need help with a school account?</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Your school administrator can check records, roles, and family access.</p></div></div>
        <Link to="/support" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-primary-800 hover:underline dark:text-primary-300">More support options <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="border-t border-slate-100 px-5 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">Sapsms is a product of <a href="https://saptechug.com" className="font-medium text-primary-800 hover:underline dark:text-primary-300">Saptech UG</a>.</div>
    </section>
  </main>;
}
