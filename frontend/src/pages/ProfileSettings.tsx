import { useState } from 'react';
import { PageHeader, ErrorNote } from '../components/ui';
import ProfileImageField from '../components/ProfileImageField';
import { useAuth } from '../lib/auth';
import { removeDetachedProfileImage } from '../lib/files';

export default function ProfileSettings() {
  const { profile, updateProfilePhoto } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const savePhoto = async (photoUrl: string) => {
    if (!profile || saving) return;
    setSaving(true);
    setError(null);
    const previous = profile.photo_url;
    const updateError = await updateProfilePhoto(photoUrl || null);
    if (updateError) setError(updateError);
    else await removeDetachedProfileImage(previous, photoUrl || null);
    setSaving(false);
  };

  if (!profile) return null;
  return <div className="mx-auto w-full max-w-3xl space-y-5">
    <PageHeader title="Your profile" subtitle="Manage the picture shown with your school account." />
    {error && <ErrorNote message={error} />}
    <section className="card p-5 sm:p-6" aria-labelledby="profile-picture-heading">
      <h2 id="profile-picture-heading" className="font-semibold text-slate-900 dark:text-white">Profile picture</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Your picture is private to your school account and appears in the app navigation.</p>
      <div className="mt-5"><ProfileImageField label="Your picture" value={profile.photo_url ?? ''} onChange={(photoUrl) => void savePhoto(photoUrl)} /></div>
      {saving && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400" role="status">Saving profile picture…</p>}
    </section>
    <section className="card p-5 sm:p-6">
      <h2 className="font-semibold text-slate-900 dark:text-white">Account details</h2>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div><dt className="text-slate-500 dark:text-slate-400">Name</dt><dd className="mt-1 font-medium text-slate-900 dark:text-white">{profile.full_name}</dd></div>
        <div><dt className="text-slate-500 dark:text-slate-400">Email</dt><dd className="mt-1 break-all font-medium text-slate-900 dark:text-white">{profile.email}</dd></div>
        <div><dt className="text-slate-500 dark:text-slate-400">Role</dt><dd className="mt-1 font-medium capitalize text-slate-900 dark:text-white">{profile.role.replace(/_/g, ' ')}</dd></div>
      </dl>
    </section>
  </div>;
}
