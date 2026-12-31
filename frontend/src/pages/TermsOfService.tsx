import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function TermsOfService() {
  return (
    <main className="min-h-screen bg-slate-100 px-5 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:py-16">
      <article className="card mx-auto max-w-3xl p-6 sm:p-10">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-primary-700 dark:text-primary-300"><ArrowLeft className="h-4 w-4" />Back to Saptech</Link>
        <p className="mt-8 text-sm text-slate-500">Updated December 31, 2026</p>
        <h1 className="mt-2 text-3xl font-bold">Terms of service</h1>
        <p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">These terms describe use of the Saptech school management service. By creating or using an account, you agree to use the service for lawful school administration and to follow your school’s access rules.</p>
        <div className="mt-8 space-y-7 text-sm leading-7 text-slate-600 dark:text-slate-300">
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">School accounts</h2><p className="mt-2">The person registering a school must be authorised to create its account. School administrators manage staff access and the school’s records. Each person should use their own account, keep their sign-in details private and tell the school administrator if they believe an account has been used without permission.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">School records</h2><p className="mt-2">Schools are responsible for the accuracy of information entered into Saptech, the permissions they grant, and the authority they have to store and share student, guardian and staff information. Do not upload information or files that you do not have permission to use.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Acceptable use</h2><p className="mt-2">Do not attempt to access another school’s account, bypass permissions, disrupt the service, upload malicious files or use Saptech to harass, defraud or unlawfully disclose information. Access may be suspended where needed to protect accounts, schools or the service.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Availability and data</h2><p className="mt-2">The service depends on internet access, hosting, database and email providers. Schools should maintain their own records and follow their deployment’s backup process. No service can guarantee uninterrupted availability or eliminate every security risk.</p></section>
          <section><h2 className="text-base font-semibold text-slate-900 dark:text-white">Changes and support</h2><p className="mt-2">Saptech may update these terms as the service changes. School users should contact their school administrator about records or access. For account and technical help, email <a className="font-medium text-primary-700 underline dark:text-primary-300" href="mailto:support@sapsms.com">support@sapsms.com</a>.</p></section>
        </div>
      </article>
    </main>
  );
}
