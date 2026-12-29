import { useEffect } from 'react';
import { AlertTriangle, HelpCircle, X } from 'lucide-react';
import { MODAL_OVERLAY_CLS, MODAL_PANEL_CLS, SECONDARY_BTN_CLS } from '../lib/ui';
import GlowButton from './GlowButton';

/**
 * Non-blocking in-app confirmation modal replacing native window.confirm().
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onCancel?.()}>
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full max-w-md p-4 ${MODAL_PANEL_CLS}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
              danger
                ? 'border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive'
                : 'border-primary/20 bg-accent text-primary'
            }`}
          >
            {danger ? (
              <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
            ) : (
              <HelpCircle className="h-5 w-5" strokeWidth={1.75} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-foreground">{title}</h3>
            {message && (
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{message}</p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="إغلاق"
            className="rounded-[var(--radius-control)] p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button type="button" disabled={busy} onClick={onCancel} className={SECONDARY_BTN_CLS}>
            {cancelLabel}
          </button>
          {danger ? (
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-destructive px-5 py-2.5 text-sm font-semibold text-destructive-foreground transition-transform hover:opacity-90 active:scale-[0.95] disabled:opacity-50"
            >
              {confirmLabel}
            </button>
          ) : (
            <GlowButton onClick={onConfirm} disabled={busy}>
              {confirmLabel}
            </GlowButton>
          )}
        </div>
      </div>
    </div>
  );
}
