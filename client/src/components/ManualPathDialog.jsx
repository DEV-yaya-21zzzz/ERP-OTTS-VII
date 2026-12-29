import { useEffect, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { INPUT_CLS, MODAL_OVERLAY_CLS, MODAL_PANEL_CLS, SECONDARY_BTN_CLS } from '../lib/ui';
import GlowButton from './GlowButton';

/**
 * Accessible inline dialog replacing native window.prompt() when Electron's
 * native folder picker is unavailable (e.g. LAN web browser sessions).
 */
export default function ManualPathDialog({
  open,
  title = 'مسار مجلد الفواتير',
  initialValue = '',
  placeholder = 'مثال: C:\\ERP-OTTS\\Invoices',
  confirmLabel = 'حفظ المسار',
  cancelLabel = 'إلغاء',
  onConfirm,
  onCancel,
}) {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (open) setValue(initialValue || '');
  }, [open, initialValue]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const submit = (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onConfirm?.(trimmed);
  };

  return (
    <div
      role="presentation"
      className={MODAL_OVERLAY_CLS}
      onClick={() => onCancel?.()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className={`w-full max-w-md space-y-4 p-5 ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-foreground">
            <FolderOpen className="size-4 text-primary" strokeWidth={1.75} />
            <h3 className="text-base font-bold">{title}</h3>
          </div>
          <button
            type="button"
            onClick={() => onCancel?.()}
            aria-label="إغلاق"
            className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        <input
          autoFocus
          dir="ltr"
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          className={`${INPUT_CLS} font-mono text-xs`}
        />

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => onCancel?.()} className={SECONDARY_BTN_CLS}>
            {cancelLabel}
          </button>
          <GlowButton type="submit" disabled={!value.trim()}>
            {confirmLabel}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
