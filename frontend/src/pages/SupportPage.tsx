import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Mail } from 'lucide-react';

export default function SupportPage() {
  return (
    <main className="min-h-screen bg-slate-100 px-5 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:py-16">
      <section className="card mx-auto max-w-2xl p-6 sm:p-10">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-primary-700 dark:text-primary-300"><ArrowLeft className="h-4 w-4" />Back to Saptech</Link>
        <h1 className="mt-8 text-3xl font-bold">Contact support</h1>
        <p className="mt-3 leading-7 text-slate-600 dark:text-slate-300">For school records, access permissions, fee information or family portal access, contact your school administrator first. They can verify your identity and update the school account.</p>
        <Link to="/help" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary-700 hover:underline dark:text-primary-300">Read the help and user guides</Link>
        <div className="mt-7 rounded-xl border border-slate-200 p-5 dark:border-slate-700"><h2 className="font-semibold">Saptech account help</h2><ul className="mt-3 list-inside list-disc space-y-2 text-sm leading-6 text-slate-600 dark:text-slate-300"><li>Use “Forgot password?” on the sign-in page to request a reset link.</li><li>Invitation links expire after 48 hours. Ask your school administrator to send another invitation if yours has expired.</li><li>Include your school name and school sign-in code when contacting support. Never send your password or a reset link.</li></ul></div>
        <a href="mailto:support@saptechug.com" className="btn-primary mt-7"><Mail className="h-4 w-4" />Email support@saptechug.com</a>
        <a href="https://saptechug.com" className="btn-secondary mt-3 sm:ml-3 sm:mt-7"><ExternalLink className="h-4 w-4" />Visit Saptech UG</a>
        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">For student record requests, contact the school directly so the request can be checked against its records.</p>
      </section>
    </main>
  );
}
