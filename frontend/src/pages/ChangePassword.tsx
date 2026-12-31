import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { ErrorNote } from '../components/ui';
import { translateCurrent } from '../lib/translations';

export default function ChangePassword() {
  const { profile, changePassword, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setSaving(true);
    const result = await changePassword(currentPassword, newPassword);
    setSaving(false);
    if (result) {
      setError(result);
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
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
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{translateCurrent("Change your temporary password")}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {profile?.full_name}, choose a new password before continuing. Use at least 12 characters.
          </p>
        </div>
        {error && <ErrorNote message={error} />}
        <label className="block text-sm font-medium">
          Current temporary password
          <input
            className="input mt-1"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your current password"
            required
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
        </label>
        <label className="block text-sm font-medium">
          New password
          <input
            className="input mt-1"
            type="password"
            autoComplete="new-password"
            placeholder="Create a new password (12 characters minimum)"
            minLength={12}
            maxLength={128}
            required
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </label>
        <label className="block text-sm font-medium">
          Confirm new password
          <input
            className="input mt-1"
            type="password"
            autoComplete="new-password"
            placeholder="Enter the new password again"
            minLength={12}
            maxLength={128}
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </label>
        <div className="flex justify-between">
          <button type="button" className="btn-secondary" onClick={() => void signOut()}>
            Sign out
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Updating...' : 'Change password'}
          </button>
        </div>
      </form>
    </div>
  );
}
