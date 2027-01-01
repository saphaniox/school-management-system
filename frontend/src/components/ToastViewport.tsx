import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';

type Toast = { id: number; kind: 'success' | 'error' | 'info'; message: string };
let toastId = 0;

const toastPresentation = {
  success: {
    title: 'Success',
    icon: CheckCircle2,
    style: 'border-emerald-200 bg-white text-emerald-950 dark:border-emerald-900 dark:bg-slate-900 dark:text-emerald-300',
    iconStyle: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  error: {
    title: 'Unable to complete request',
    icon: CircleAlert,
    style: 'border-red-200 bg-white text-red-950 dark:border-red-900 dark:bg-slate-900 dark:text-red-300',
    iconStyle: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  info: {
    title: 'Information',
    icon: Info,
    style: 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200',
    iconStyle: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
};

export default function ToastViewport() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<Partial<Toast>>).detail;
      if (!detail || typeof detail.message !== 'string' || !detail.message.trim()) return;
      const kind = detail.kind === 'error' || detail.kind === 'success' ? detail.kind : 'info';
      const toast: Toast = { id: ++toastId, kind, message: detail.message };
      setToasts((current) => [...current.slice(-2), toast]);
      window.setTimeout(
        () => setToasts((current) => current.filter((item) => item.id !== toast.id)),
        kind === 'error' ? 8500 : 5000
      );
    };
    window.addEventListener('sap:toast', receive);
    return () => window.removeEventListener('sap:toast', receive);
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-x-3 top-3 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:top-5 sm:w-[min(24rem,calc(100vw-2rem))]"
      aria-label="Notifications"
      aria-live="polite"
      aria-relevant="additions text"
    >
      {toasts.map((toast) => {
        const presentation = toastPresentation[toast.kind];
        const Icon = presentation.icon;
        return (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border px-4 py-3 shadow-lg shadow-slate-900/10 ${presentation.style}`}
          >
            <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${presentation.iconStyle}`}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{presentation.title}</p>
              <p className="mt-0.5 text-sm leading-5 opacity-90">{toast.message}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              className="-mr-1 -mt-1 rounded-md p-1 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
