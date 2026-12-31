import { Children, cloneElement, isValidElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, Moon, Sun } from 'lucide-react';
import { translateCurrent } from '../lib/translations';
import { useTheme } from '../lib/theme';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
    >
      {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} />;
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{translateCurrent(title)}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{translateCurrent(subtitle)}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
    >
      {translateCurrent(message)}
    </div>
  );
}

export function EmptyState({ icon, title, hint }: { icon?: React.ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      {icon && <div className="text-slate-300 dark:text-slate-600">{icon}</div>}
      <p className="font-medium text-slate-600 dark:text-slate-300">{translateCurrent(title)}</p>
      {hint && <p className="max-w-sm text-sm text-slate-400 dark:text-slate-500">{translateCurrent(hint)}</p>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  labelledBy,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  labelledBy?: string;
}) {
  const generatedTitleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const focusableElements = () =>
      Array.from(dialog?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) ?? []);
    const firstContentControl = focusableElements().find((element) => element !== closeButtonRef.current);
    (firstContentControl ?? dialog)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const elements = focusableElements();
      if (elements.length === 0) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        className="card relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? generatedTitleId}
        tabIndex={-1}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id={labelledBy ?? generatedTitleId} className="text-lg font-semibold text-slate-900 dark:text-white">{translateCurrent(title)}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={translateCurrent('Close')}
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export interface SearchableSelectOption {
  value: string;
  label: string;
  searchText?: string;
}

export function SearchableSelect({
  id,
  value,
  options,
  onChange,
  className = 'input',
  searchPlaceholder,
  emptyLabel,
  disabled = false,
  required = false,
}: {
  id?: string;
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
  className?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return options;
    return options.filter((option) =>
      `${option.label} ${option.value} ${option.searchText ?? ''}`.toLocaleLowerCase().includes(normalizedQuery)
    );
  }, [options, query]);
  const selectedOption = options.find((option) => option.value === value);
  const visibleOptions = selectedOption && !filteredOptions.some((option) => option.value === value)
    ? [selectedOption, ...filteredOptions]
    : filteredOptions;

  return (
    <div className="space-y-1.5">
      <input
        id={searchId}
        type="search"
        className="input"
        aria-label={searchPlaceholder ?? translateCurrent('Search options')}
        placeholder={searchPlaceholder ?? translateCurrent('Search options')}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
        disabled={disabled}
      />
      <select
        id={id}
        className={className}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setQuery('');
        }}
        disabled={disabled}
        required={required}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {visibleOptions.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
        {visibleOptions.length === 0 && <option value="" disabled>{translateCurrent('No matching options')}</option>}
      </select>
    </div>
  );
}

export function Field({
  label,
  children,
  id,
}: {
  label: string;
  children: React.ReactNode;
  id?: string;
}) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const controls = Children.map(children, (child) =>
    isValidElement<{ id?: string }>(child) &&
    (child.type === 'input' || child.type === 'select' || child.type === 'textarea' || child.type === SearchableSelect)
      ? cloneElement(child, { id: controlId })
      : child
  );
  return (
    <div>
      <label htmlFor={controlId} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{translateCurrent(label)}</label>
      {controls}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    present: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    paid: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    absent: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    unpaid: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    late: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    partial: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    excused: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
    withdrawn: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    transferred: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    suspended: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    provisioning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  };
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={`badge ${styles[status] ?? 'bg-slate-200 text-slate-600'}`}>{translateCurrent(label)}</span>;
}
