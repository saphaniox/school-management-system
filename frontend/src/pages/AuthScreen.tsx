import { useState } from 'react';
import { ArrowLeft, Moon, Sun, Loader2 } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { PasswordInput, SearchableSelect } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { configureDocumentLocale, countryOptions, currencyOptions, defaultCurrencyForCountry } from '../lib/regional-data';
import { languageOptions, type LanguageCode } from '../lib/regional-data';
import { timeZoneOptions } from '../lib/regional-data';
import { translateCurrent } from '../lib/translations';
import { Link, useNavigate } from 'react-router-dom';

type Mode = 'signin' | 'signup';

export default function AuthScreen({ initialMode = 'signin' }: { initialMode?: Mode }) {
  const navigate = useNavigate();
  const { signIn, signUpSchool, authError } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [country, setCountry] = useState('Uganda');
  const [currency, setCurrency] = useState('UGX');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('en');
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let err: string | null;
      if (mode === 'signin') {
        err = await signIn(schoolCode, email, password);
      } else {
        err = await signUpSchool(email, password, fullName, schoolName, country, currency, timezone, preferredLanguage);
      }
      if (err) setError(err);
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500';

  return (
    <div className="flex min-h-screen bg-slate-100 dark:bg-slate-950">
      <div className="relative hidden flex-1 overflow-hidden bg-primary-900 lg:block">
        <div className="absolute inset-0 bg-primary-900" aria-hidden="true" />
        <div className="relative z-10 flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-3 text-white">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-white p-0.5">
              <BrandMark className="h-full w-full" />
            </div>
            <span className="text-2xl font-bold tracking-tight">Sapsms</span>
          </div>
          <div className="max-w-md text-white">
            <h1 className="text-4xl font-bold leading-tight">Student records, attendance, exams, and fees in Sapsms.</h1>
            <p className="mt-4 text-lg text-primary-100">Keep the main school records together and give staff access according to their role.</p>
          </div>
          <p className="text-sm text-primary-200">Sapsms school management</p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 lg:hidden">
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-white p-0.5">
                  <BrandMark className="h-full w-full" />
                </div>
                <span className="text-xl font-bold text-slate-900 dark:text-white">Sapsms</span>
              </div>
              <button
                onClick={toggleTheme}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                aria-label={translateCurrent('Toggle dark mode')}
              >
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
            </div>
            <Link
              to="/"
              className="mt-4 inline-flex items-center gap-2 rounded-lg py-2 text-sm font-medium text-slate-600 hover:text-primary-700 dark:text-slate-300 dark:hover:text-primary-300"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to home
            </Link>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            {translateCurrent(mode === 'signin' ? 'Welcome back' : 'Register your school')}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {mode === 'signin'
              ? 'Sign in to your school dashboard.'
              : 'Create your school account to get started.'}
          </p>

          {(error || authError) && (
            <div
              role="alert"
              aria-live="assertive"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
            >
              {error ?? authError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signin' && (
              <div>
                <label htmlFor="auth-school-code" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {translateCurrent("School code")}
                </label>
                <input
                  id="auth-school-code"
                  className={inputClass}
                  value={schoolCode}
                  onChange={(e) => setSchoolCode(e.target.value.toUpperCase())}
                  autoComplete="organization"
                  maxLength={16}
                  pattern="([0-9]{5}|[A-HJ-NP-Z2-9]{5}|[A-Fa-f0-9]{10}|[A-Fa-f0-9]{16})"
                  placeholder={translateCurrent("School code")}
                  required
                />
              </div>
            )}
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="auth-full-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {translateCurrent("Your full name")}
                  </label>
                  <input
                    id="auth-full-name"
                    className={inputClass}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Jane Nakato"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="auth-school-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {translateCurrent("School name")}
                  </label>
                  <input
                    id="auth-school-name"
                    className={inputClass}
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="Example School"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-country" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {translateCurrent("Country (optional)")}
                    </label>
                    <SearchableSelect
                      id="auth-country"
                      className={inputClass}
                      value={country}
                      options={countryOptions.map((option) => ({ value: option.name, label: option.name, searchText: option.code }))}
                      searchPlaceholder="Search countries"
                      onChange={(value) => {
                        setCountry(value);
                        setCurrency(defaultCurrencyForCountry(value));
                        configureDocumentLocale(preferredLanguage, value);
                      }}
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-timezone" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {translateCurrent("School time zone (optional)")}
                    </label>
                    <SearchableSelect
                      id="auth-timezone"
                      className={inputClass}
                      value={timezone}
                      options={timeZoneOptions.map((option) => ({ value: option, label: option }))}
                      searchPlaceholder="Search time zones"
                      onChange={setTimezone}
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-language" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {translateCurrent("Interface language (optional)")}
                    </label>
                    <SearchableSelect
                      id="auth-language"
                      className={inputClass}
                      value={preferredLanguage}
                      options={languageOptions.map((option) => ({ value: option.code, label: option.name, searchText: option.code }))}
                      searchPlaceholder="Search languages"
                      onChange={(value) => {
                        const language = value as LanguageCode;
                        setPreferredLanguage(language);
                        configureDocumentLocale(language, country);
                      }}
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-currency" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {translateCurrent("Currency (optional)")}
                    </label>
                    <SearchableSelect
                      id="auth-currency"
                      className={inputClass}
                      value={currency}
                      options={currencyOptions.map((option) => ({ value: option.code, label: `${option.name} (${option.code})`, searchText: option.code }))}
                      searchPlaceholder="Search currencies"
                      onChange={setCurrency}
                    />
                  </div>
                </div>
              </>
            )}
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {translateCurrent("Email address")}
              </label>
              <input
                id="auth-email"
                type="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@school.com"
                required
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {translateCurrent("Password")}
              </label>
              <PasswordInput
                id="auth-password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signin' ? 'Enter your password' : 'Create a password (4 characters minimum)'}
                minLength={mode === 'signin' ? undefined : 4}
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {translateCurrent(mode === 'signin' ? 'Sign in' : 'Create school account')}
            </button>
          </form>

          {mode === 'signin' && (
            <div className="mt-4 text-right">
              <Link to="/forgot-password" className="text-sm font-medium text-primary-700 hover:underline dark:text-primary-300">Forgot your password?</Link>
            </div>
          )}

          {mode === 'signin' && (
            <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">
              Platform administrator?{' '}
              <Link to="/platform/login" className="font-semibold text-primary-700 hover:underline dark:text-primary-300">Sign in without a school code</Link>
            </p>
          )}

          {mode === 'signup' && (
            <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Your school code will be available in Settings after registration. Share it with your staff so they can sign in.
            </p>
          )}
          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
            <button
              onClick={() => {
                const nextMode = mode === 'signin' ? 'signup' : 'signin';
                setMode(nextMode);
                navigate(nextMode === 'signup' ? '/register' : '/login');
                setError(null);
              }}
              className="font-semibold text-primary-600 hover:underline dark:text-primary-400"
            >
              {translateCurrent(mode === 'signin' ? 'Register your school' : 'Sign in')}
            </button>
          </p>
          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400"><Link to="/help" className="font-medium text-primary-700 hover:underline dark:text-primary-300">Help and user guides</Link></p>
        </div>
      </div>
    </div>
  );
}
