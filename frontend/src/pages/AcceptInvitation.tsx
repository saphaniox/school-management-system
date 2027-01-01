import { useState } from 'react';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorNote, PasswordInput } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { translateCurrent } from '../lib/translations';

export default function AcceptInvitation() {
  const { theme, toggleTheme } = useTheme();
  const [searchParams] = useSearchParams();
  const schoolCode = searchParams.get('school_code') ?? '';
  const token = searchParams.get('token') ?? '';
  const navigate = useNavigate();
  const { acceptInvitation } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(
    token && schoolCode ? null : 'This invitation link is missing its school code or token.'
  );
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setSaving(true);
    const result = await acceptInvitation(schoolCode, token, password);
    setSaving(false);
    if (result) {
      setError(result);
      return;
    }
    navigate('/', { replace: true });
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-100 px-4 dark:bg-slate-950">
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute right-4 top-4 rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
        aria-label={translateCurrent('Toggle dark mode')}
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
      <form onSubmit={submit} className="card w-full max-w-md space-y-4 p-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{translateCurrent("Accept your staff invitation")}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Create a password of at least 4 characters. This link can be used once and expires after 48 hours.
          </p>
        </div>
        {error && <ErrorNote message={error} />}
        <label className="block text-sm font-medium">
          New password
          <PasswordInput
            className="input mt-1"
            autoComplete="new-password"
            placeholder="Create a password (4 characters minimum)"
            minLength={4}
            maxLength={128}
            required
            disabled={!token || !schoolCode}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <label className="block text-sm font-medium">
          Confirm password
          <PasswordInput
            className="input mt-1"
            autoComplete="new-password"
            placeholder="Enter the new password again"
            minLength={4}
            maxLength={128}
            required
            disabled={!token || !schoolCode}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </label>
        <button type="submit" className="btn-primary w-full" disabled={saving || !token || !schoolCode}>
          {saving ? 'Creating account...' : 'Accept invitation'}
        </button>
        <Link to="/login" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-primary-700 hover:underline dark:text-primary-300">
          <ArrowLeft className="h-4 w-4" />Back to school sign in
        </Link>
      </form>
    </div>
  );
}
