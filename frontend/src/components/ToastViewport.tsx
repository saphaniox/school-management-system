import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';

type Toast = { id: number; kind: 'success' | 'error' | 'info'; message: string };
let toastId = 0;

export default function ToastViewport() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<Partial<Toast>>).detail;
      if (!detail || typeof detail.message !== 'string' || !detail.message.trim()) return;
      const toast: Toast = { id: ++toastId, kind: detail.kind === 'error' || detail.kind === 'success' ? detail.kind : 'info', message: detail.message };
      setToasts((current) => [...current.slice(-2), toast]);
      window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== toast.id)), 5500);
    };
    window.addEventListener('sap:toast', receive);
    return () => window.removeEventListener('sap:toast', receive);
  }, []);

  return <div className="pointer-events-none fixed inset-x-3 top-3 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:top-5 sm:w-[min(24rem,calc(100vw-2rem))]" aria-label="Notifications" aria-live="polite">
    {toasts.map((toast) => {
      const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? CircleAlert : Info;
      const tone = toast.kind === 'success' ? 'border-emerald-200 text-emerald-800 dark:border-emerald-900 dark:text-emerald-300' : toast.kind === 'error' ? 'border-red-200 text-red-800 dark:border-red-900 dark:text-red-300' : 'border-slate-200 text-slate-800 dark:border-slate-700 dark:text-slate-200';
      return <div key={toast.id} role={toast.kind === 'error' ? 'alert' : 'status'} className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white px-4 py-3 shadow-lg dark:bg-slate-900 ${tone}`}>
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm leading-5">{toast.message}</p>
        <button type="button" aria-label="Dismiss notification" className="-mr-1 -mt-1 rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}><X className="h-4 w-4" /></button>
      </div>;
    })}
  </div>;
}
