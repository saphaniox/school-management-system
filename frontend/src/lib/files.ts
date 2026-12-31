import { api } from './api';

export async function removeDetachedProfileImage(previousUrl: string | null | undefined, currentUrl: string | null | undefined) {
  if (!previousUrl || previousUrl === currentUrl) return;
  const match = previousUrl.match(/^\/api\/files\/([0-9a-fA-F-]{36})$/);
  if (!match) return;
  try { await api.remove('files', match[1]!); } catch { /* Keep the profile change if file cleanup fails. */ }
}
