import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function PrivacyNotice() {
  return (
    <main className="min-h-screen bg-slate-100 px-5 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:py-16">
      <article className="card mx-auto max-w-3xl p-6 sm:p-10">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-primary-700 dark:text-primary-300"><ArrowLeft className="h-4 w-4" />Back to Saptech</Link>
        <p className="mt-8 text-sm text-slate-500">Updated December 31, 2026</p>
        <h1 className="mt-2 text-3xl font-bold">Privacy notice</h1>
        <p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">Saptech is school management software. Schools decide which student, staff and family records to enter and which staff accounts can access them. Saptech operates the software and stores those records for each school.</p>
        <div className="mt-8 space-y-7 text-sm leading-7 text-slate-600 dark:text-slate-300">
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Information in the service</h2><p className="mt-2">Depending on how a school uses Saptech, records can include names, admission numbers, contact details, class assignments, attendance, exam results, invoices, payments, announcements and profile images or documents. Account records include names, email addresses, roles and password hashes. The service also keeps session and audit records needed to sign users in and record changes.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">How information is used</h2><p className="mt-2">The service uses these records to provide school administration features, control access by role, send requested account and access emails, and maintain audit history. Saptech does not sell student or school records.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Storage and access</h2><p className="mt-2">School records are stored in a separate PostgreSQL database for each school. Uploaded files are stored on private backend storage and served through authenticated API requests. School administrators can manage school accounts and records; staff access depends on their role. Platform support accounts have restricted access to the school directory and platform audit information.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Service providers</h2><p className="mt-2">A deployment may use its selected VPS, database, Vercel and email providers such as Resend or Brevo to run the service and deliver messages. The school operator should identify the providers used by its deployment and review their terms and data locations.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Retention and requests</h2><p className="mt-2">School administrators manage school records in the service. Backups may retain deleted records until those backups expire under the deployment’s backup policy. If you are a student, parent or staff member, contact your school administrator to ask about a record, correction or deletion. For account or service issues, contact <a className="font-medium text-primary-700 underline dark:text-primary-300" href="mailto:support@sapsms.com">support@sapsms.com</a>.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Children’s information</h2><p className="mt-2">Schools must only enter and share children’s information where they have the authority and permissions required for their school and jurisdiction. Family portal access is limited to student records linked by a school administrator.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Security and questions</h2><p className="mt-2">The service uses role checks, tenant-specific databases, private file storage and secure session cookies. No online service can promise that every risk is eliminated. Report a suspected account or data issue to your school administrator and <a className="font-medium text-primary-700 underline dark:text-primary-300" href="mailto:support@sapsms.com">support@sapsms.com</a>.</p></section>
        </div>
      </article>
    </main>
  );
}
