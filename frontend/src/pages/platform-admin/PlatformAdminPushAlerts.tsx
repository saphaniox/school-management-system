import { useEffect, useState } from 'react';
import { BellRing, BellOff } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';

function decodePushKey(value: string) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const decoded = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}

export default function PlatformAdminPushAlerts() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    setSupported(true);
    void navigator.serviceWorker.ready.then(async (registration) => {
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return;
      const value = subscription.toJSON();
      if (!value.keys?.p256dh || !value.keys.auth) return;
      await api.platform.saveAdminPushSubscription({
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime,
        keys: { p256dh: value.keys.p256dh, auth: value.keys.auth },
      });
      setEnabled(true);
    }).catch(() => undefined);
  }, []);

  const toggle = async () => {
    setBusy(true);
    setMessage('');
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (enabled && existing) {
        await api.platform.removeAdminPushSubscription(existing.endpoint);
        await existing.unsubscribe();
        setEnabled(false);
        setMessage('New school alerts are off for this device.');
        return;
      }
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      if (permission !== 'granted') throw new Error('Allow notifications in your browser to receive school registration alerts.');
      const key = await api.notifications.pushKey();
      if (!key.configured || !key.public_key) throw new Error('Web push is not configured on the server.');
      const subscription = existing ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodePushKey(key.public_key) });
      const value = subscription.toJSON();
      if (!value.keys?.p256dh || !value.keys.auth) throw new Error('The browser did not provide valid push keys.');
      await api.platform.saveAdminPushSubscription({
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime,
        keys: { p256dh: value.keys.p256dh, auth: value.keys.auth },
      });
      setEnabled(true);
      setMessage('New school registration alerts are enabled on this device.');
    } catch (error) {
      setMessage(errorMessage(error, 'Could not update push alert settings.'));
    } finally {
      setBusy(false);
    }
  };

  return <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="registration-alerts-title">
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"><BellRing className="h-5 w-5" /></span>
      <div className="min-w-0"><h2 id="registration-alerts-title" className="font-semibold text-slate-900 dark:text-white">New school alerts</h2><p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-400">Email alerts go to active super admins. Enable browser alerts on this device to receive a push when a school registers.</p>{message && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300" role="status">{message}</p>}</div>
    </div>
    {supported ? <button type="button" className={enabled ? 'btn-secondary shrink-0' : 'btn-primary shrink-0'} disabled={busy} onClick={() => void toggle()}>{enabled ? <BellOff className="h-4 w-4" /> : <BellRing className="h-4 w-4" />}{busy ? 'Saving…' : enabled ? 'Turn off on this device' : 'Enable browser alerts'}</button> : <p className="text-sm text-slate-500 dark:text-slate-400">Browser push is not supported here.</p>}
  </section>;
}
