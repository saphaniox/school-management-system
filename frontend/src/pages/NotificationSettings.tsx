import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { api, errorMessage, type PushSubscriptionInput } from '../lib/api';
import { ErrorNote, PageHeader, Spinner } from '../components/ui';

function decodeKey(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export default function NotificationSettings() {
  const [configured, setConfigured] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        setPermission('unsupported');
        setBusy(false);
        return;
      }
      setPermission(Notification.permission);
      const key = await api.notifications.pushKey();
      setConfigured(key.configured && Boolean(key.public_key));
      const registration = await navigator.serviceWorker.ready;
      setSubscribed(Boolean(await registration.pushManager.getSubscription()));
    } catch (cause) {
      setError(errorMessage(cause, 'Notification settings could not be loaded.'));
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const enable = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const key = await api.notifications.pushKey();
      if (!key.configured || !key.public_key) throw new Error('Web push has not been configured by Saptech yet.');
      const nextPermission = await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== 'granted') throw new Error('Notifications are blocked in this browser. Allow notifications in browser settings, then try again.');
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(key.public_key) });
      const json = subscription.toJSON();
      if (!json.keys?.p256dh || !json.keys.auth) throw new Error('The browser did not return the required push keys.');
      const input: PushSubscriptionInput = {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      };
      await api.notifications.subscribe(input);
      setSubscribed(true);
      setNotice('Browser notifications are enabled for this account on this device.');
    } catch (cause) {
      setError(errorMessage(cause, 'Notifications could not be enabled.'));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await api.notifications.unsubscribe(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      setNotice('Browser notifications are disabled for this account on this device.');
    } catch (cause) {
      setError(errorMessage(cause, 'Notifications could not be disabled.'));
    } finally {
      setBusy(false);
    }
  };

  return <div className="max-w-3xl space-y-5">
    <PageHeader title="Notifications" subtitle="Choose whether this browser can receive Saptech updates." />
    {error && <ErrorNote message={error} />}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{notice}</p>}
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300">{subscribed ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}</div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-slate-900 dark:text-white">Web push on this device</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">Receive school notices in this browser, including when Saptech is not open. You can turn notifications off here or in your browser settings.</p>
          {permission === 'unsupported' && <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">This browser does not support web push notifications.</p>}
          {permission === 'denied' && <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">Notifications are blocked by your browser. Change the site permission in browser settings to enable them.</p>}
          {!configured && permission !== 'unsupported' && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Web push is not configured on the server yet.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {subscribed ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => void disable()}>{busy && <Spinner className="h-4 w-4" />}Turn off notifications</button> : <button type="button" className="btn-primary" disabled={busy || !configured || permission === 'unsupported'} onClick={() => void enable()}>{busy && <Spinner className="h-4 w-4" />}Enable notifications</button>}
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void refresh()}>Refresh status</button>
          </div>
        </div>
      </div>
    </section>
    <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Web push requires HTTPS and permission from the browser. Notification delivery is controlled by the browser and device settings.</p>
  </div>;
}
