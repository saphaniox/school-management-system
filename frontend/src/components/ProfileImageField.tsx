import { useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { Spinner } from './ui';

export default function ProfileImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file?: File) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const saved = await api.files.upload(file);
      onChange(saved.url);
    } catch (uploadError) {
      setError(errorMessage(uploadError, 'Could not upload this image.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label} <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span></label>
      <div className="flex items-center gap-4">
        <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
          {value ? <img src={value} alt={`${label} preview`} className="h-full w-full object-cover" /> : <span className="text-xs text-slate-400">No image</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="btn-secondary cursor-pointer">
            {busy ? <Spinner /> : null}{busy ? 'Uploading' : value ? 'Replace image' : 'Upload image'}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/tiff,image/avif,image/heic,image/heif,.heic,.heif" className="sr-only" disabled={busy} onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.currentTarget.value = '';
            }} />
          </label>
          {value && <button type="button" className="btn-secondary" disabled={busy} onClick={() => onChange('')}>Remove</button>}
        </div>
      </div>
      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">JPEG, PNG, WebP, GIF, TIFF, AVIF, HEIC or HEIF. Maximum 8 MB.</p>
      {error && <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
