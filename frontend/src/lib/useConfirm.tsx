import { useState } from 'react';
import { Modal } from '../components/ui';
import { translateCurrent } from './translations';

interface ConfirmationOptions {
  title: string;
  message: string;
  confirmLabel?: string;
}

export function useConfirm() {
  const [pending, setPending] = useState<{
    options: ConfirmationOptions;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const confirm = (options: ConfirmationOptions) =>
    new Promise<boolean>((resolve) => setPending({ options, resolve }));
  const answer = (confirmed: boolean) => {
    const current = pending;
    setPending(null);
    current?.resolve(confirmed);
  };
  const dialog = pending ? (
    <Modal open title={pending.options.title} onClose={() => answer(false)}>
      <p className="text-sm text-slate-600 dark:text-slate-300">{translateCurrent(pending.options.message)}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={() => answer(false)}>{translateCurrent('Cancel')}</button>
        <button type="button" className="btn-danger" onClick={() => answer(true)}>
          {translateCurrent(pending.options.confirmLabel ?? 'Delete')}
        </button>
      </div>
    </Modal>
  ) : null;
  return { confirm, dialog };
}
