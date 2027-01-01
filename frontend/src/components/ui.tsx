import { Children, cloneElement, isValidElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, CircleAlert, Eye, EyeOff, Loader2, Moon, Sun, X } from 'lucide-react';
import { translateCurrent } from '../lib/translations';
import { useTheme } from '../lib/theme';
import { otherOptionValue } from '../lib/other-option';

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

export function PasswordInput({ className = 'input', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={`${className} pe-11`} />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="absolute inset-y-0 end-1 inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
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
    <div className="mb-6 flex min-w-0 flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="break-words text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">{translateCurrent(title)}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">{translateCurrent(subtitle)}</p>}
      </div>
      {action && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0 sm:justify-end">{action}</div>}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    setVisible(true);
  }, [message]);
  if (!visible) return null;
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold">We couldn't complete this request</p>
        <p className="mt-0.5 leading-5">{translateCurrent(message)}</p>
      </div>
      <button
        type="button"
        aria-label="Dismiss error"
        className="-mr-1 -mt-1 shrink-0 rounded-md p-1 text-red-700 transition hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/50"
        onClick={() => setVisible(false)}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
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
        className="card relative z-10 max-h-[min(90vh,calc(100dvh-2rem))] w-full max-w-lg overscroll-contain overflow-y-auto p-4 sm:p-6"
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
  placeholder = 'Select an option',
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
  placeholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const listId = useId();
  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return options;
    return options.filter((option) =>
      `${option.label} ${option.value} ${option.searchText ?? ''}`.toLocaleLowerCase().includes(normalizedQuery)
    );
  }, [options, query]);
  const selectedOption = options.find((option) => option.value === value);
  const menuItems = [
    ...(emptyLabel !== undefined && (!query || emptyLabel.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
      ? [{ value: '', label: emptyLabel }]
      : []),
    ...filteredOptions,
  ];

  useEffect(() => {
    const input = inputRef.current;
    input?.setCustomValidity(required && !value ? 'Choose an option from the list.' : '');
  }, [required, value]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, menuItems.length, open]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [open]);

  const choose = (nextValue: string) => {
    onChange(nextValue);
    setQuery('');
    setOpen(false);
    setActiveIndex(0);
  };

  const moveActive = (direction: -1 | 1) => {
    if (menuItems.length === 0) return;
    setActiveIndex((current) => (current + direction + menuItems.length) % menuItems.length);
  };

  return (
    <div ref={rootRef} className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && menuItems[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        aria-required={required}
        autoComplete="off"
        className={`${className} pr-10`}
        placeholder={open ? (searchPlaceholder ?? translateCurrent('Search options')) : placeholder}
        value={open ? query : (selectedOption?.label ?? (value === '' ? emptyLabel ?? '' : ''))}
        onClick={() => {
          if (!open) {
            setQuery('');
            setActiveIndex(0);
            setOpen(true);
          }
        }}
        onChange={(event) => {
          const nextQuery = event.target.value;
          setOpen(true);
          setQuery(nextQuery);
          setActiveIndex(0);
          if (value) onChange('');
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) {
              setOpen(true);
              setQuery('');
              setActiveIndex(0);
            } else {
              moveActive(1);
            }
          } else if (event.key === 'ArrowUp' && open) {
            event.preventDefault();
            moveActive(-1);
          } else if (event.key === 'Enter') {
            event.preventDefault();
            if (!open) {
              setOpen(true);
              setQuery('');
              setActiveIndex(0);
            } else if (menuItems[activeIndex]) {
              choose(menuItems[activeIndex].value);
            }
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            setOpen(false);
            setQuery('');
          } else if (event.key === 'Tab') {
            setOpen(false);
            setQuery('');
          }
        }}
        disabled={disabled}
      />
      <ChevronDown className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition-transform dark:text-slate-400 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      {open && (
        <div className="absolute z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div id={listId} role="listbox" aria-label={searchPlaceholder ?? translateCurrent('Search options')}>
            {menuItems.map((option, index) => (
              <div
                id={`${listId}-${index}`}
                ref={(element) => { optionRefs.current[index] = element; }}
                key={`${option.value || 'empty'}-${option.label}`}
                role="option"
                aria-selected={option.value === value}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${
                  index === activeIndex
                    ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                }`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option.value)}
              >
                <span className="truncate">{option.label}</span>
                {option.value === value && <Check className="h-4 w-4 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden="true" />}
              </div>
            ))}
            {menuItems.length === 0 && <p className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400">{translateCurrent('No matching options')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function SearchableSelectWithOther({
  id,
  value,
  options,
  onChange,
  className = 'input',
  searchPlaceholder,
  placeholder,
  emptyLabel,
  otherPlaceholder = 'Enter a custom value',
  maxLength = 100,
  required = false,
}: {
  id?: string;
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
  className?: string;
  searchPlaceholder?: string;
  placeholder?: string;
  emptyLabel?: string;
  otherPlaceholder?: string;
  maxLength?: number;
  required?: boolean;
}) {
  const isOther = value === otherOptionValue || (value !== '' && !options.some((option) => option.value === value));
  const selectedValue = isOther ? otherOptionValue : value;
  const customValue = value.startsWith(otherOptionValue) ? value.slice(otherOptionValue.length) : isOther ? value : '';
  return (
    <div>
      <SearchableSelect
        id={id}
        value={selectedValue}
        options={[...options, { value: otherOptionValue, label: 'Other' }]}
        onChange={onChange}
        className={className}
        searchPlaceholder={searchPlaceholder}
        placeholder={placeholder}
        emptyLabel={emptyLabel}
        required={required && !isOther}
      />
      {isOther && (
        <input
          id={id ? `${id}-other` : undefined}
          aria-label="Custom value"
          className={`${className} mt-2`}
          value={customValue}
          onChange={(event) => onChange(`${otherOptionValue}${event.target.value}`)}
          placeholder={otherPlaceholder}
          maxLength={maxLength}
          required={required}
        />
      )}
    </div>
  );
}

export function Field({
  label,
  children,
  id,
  required: requiredOverride,
}: {
  label: string;
  children: React.ReactNode;
  id?: string;
  required?: boolean;
}) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const childElements = Children.toArray(children).filter((child) => isValidElement(child));
  const required = requiredOverride ?? childElements.some((child) =>
    isValidElement<{ required?: boolean }>(child) && child.props.required === true
  );
  const controls = Children.map(children, (child) =>
    isValidElement<{ id?: string }>(child) &&
    (child.type === 'input' || child.type === 'select' || child.type === 'textarea' || child.type === SearchableSelect || child.type === SearchableSelectWithOther)
      ? cloneElement(child, { id: controlId })
      : child
  );
  return (
    <div>
      <label htmlFor={controlId} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
        {translateCurrent(label)}{!required && !label.toLowerCase().includes('(optional)') && <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">(optional)</span>}
      </label>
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
