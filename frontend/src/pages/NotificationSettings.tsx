import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, Check, MailOpen, RefreshCw } from 'lucide-react';
import { api, errorMessage, type PushSubscriptionInput } from '../lib/api';
import type { UserNotification } from '../lib/models';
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
  const [inbox, setInbox] = useState<UserNotification[]>([]);
  const [inboxBusy, setInboxBusy] = useState(true);

  const loadInbox = useCallback(async () => {
    try { setInbox(await api.notifications.inbox()); }
    catch { /* The shared alert reports request failures. */ }
    finally { setInboxBusy(false); }
  }, []);

  useEffect(() => {
    void loadInbox();
    const interval = window.setInterval(() => void loadInbox(), 45_000);
    const onFocus = () => void loadInbox();
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', onFocus); };
  }, [loadInbox]);

  const markOneRead = async (item: UserNotification) => {
    if (item.read_at) return;
    try {
      await api.notifications.markRead(item.id);
      setInbox((current) => current.map((row) => row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row));
    } catch { /* The shared alert reports request failures. */ }
  };
  const markAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      setInbox((current) => current.map((row) => ({ ...row, read_at: row.read_at ?? new Date().toISOString() })));
    } catch { /* The shared alert reports request failures. */ }
  };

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
      window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'success', message: 'Browser notifications are enabled on this device.' } }));
    } catch (cause) {
      setError(errorMessage(cause, 'Notifications could not be enabled.'));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await api.notifications.unsubscribe(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'success', message: 'Browser notifications are disabled on this device.' } }));
    } catch (cause) {
      setError(errorMessage(cause, 'Notifications could not be disabled.'));
    } finally {
      setBusy(false);
    }
  };

  return <div className="max-w-3xl space-y-5">
    <PageHeader title="Notifications" subtitle="Review school updates and manage browser alerts for this account and device." />
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:px-6">
        <div><h2 className="font-semibold text-slate-900 dark:text-white">Inbox</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Private updates for your school account.</p></div>
        <div className="flex gap-2"><button type="button" className="btn-secondary" disabled={inboxBusy} onClick={() => void loadInbox()}><RefreshCw className="h-4 w-4" />Refresh</button>{inbox.some((item) => !item.read_at) && <button type="button" className="btn-secondary" onClick={() => void markAllRead()}><Check className="h-4 w-4" />Mark all read</button>}</div>
      </div>
      {inboxBusy ? <div className="flex justify-center p-8"><Spinner /></div> : inbox.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">{inbox.map((item) => <article key={item.id} className={`flex gap-3 px-5 py-4 sm:px-6 ${item.read_at ? '' : 'bg-primary-50/60 dark:bg-primary-950/20'}`}>
        <div className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${item.read_at ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' : 'bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300'}`}><Bell className="h-4 w-4" /></div>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><h3 className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</h3>{!item.read_at && <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-medium text-primary-800 dark:bg-primary-900 dark:text-primary-200">New</span>}</div><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-5 text-slate-600 dark:text-slate-300">{item.body}</p>{item.href !== '/#/notifications' && <Link className="mt-2 inline-flex text-sm font-medium text-primary-700 hover:underline dark:text-primary-300" to={item.href.startsWith('/#/') ? item.href.slice(2) : '/notifications'} onClick={() => void markOneRead(item)}>Open update</Link>}<time className="mt-2 block text-xs text-slate-500" dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time></div>
        {!item.read_at && <button type="button" className="btn-secondary h-fit shrink-0 px-2.5" aria-label={`Mark ${item.title} as read`} title="Mark as read" onClick={() => void markOneRead(item)}><MailOpen className="h-4 w-4" /></button>}
      </article>)}</div> : <div className="px-5 py-12 text-center sm:px-6"><BellOff className="mx-auto h-7 w-7 text-slate-400" /><p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">You’re all caught up</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">New school updates will appear here.</p></div>}
    </section>
    {error && <ErrorNote message={error} />}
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
