import { useEffect, useRef, useState } from 'react';
import { Asterisk, Infinity as InfinityIcon, X } from 'lucide-react';
import { number } from '../lib/format';
import {
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';

/**
 * Minimal quantity multiplier card triggered by the `*` keyboard shortcut.
 * Shows only: product name, stock quantity, and the quantity input field.
 */
export default function MultiplyQtyModal({
  title = 'تحديد الكمية',
  productName = '',
  stockQuantity = null,
  isService = false,
  isBundle = false,
  pendingMode = false,
  allowNegativeStock = true,
  ignoreStockLimit = false,
  initialQty = '',
  stockLabel = 'المخزون',
  confirmLabel = 'تطبيق',
  onConfirm,
  onClose,
}) {
  const [raw, setRaw] = useState(initialQty !== '' && initialQty != null ? String(initialQty) : '');
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const parsedQty = Math.round(Number(raw));
  const hasStockCap =
    !ignoreStockLimit &&
    !allowNegativeStock &&
    !pendingMode &&
    !isService &&
    !isBundle &&
    stockQuantity != null;

  const isOverStock = hasStockCap && Number.isFinite(parsedQty) && parsedQty > Number(stockQuantity);

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    if (raw.trim() === '' || !Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('أدخل كمية أكبر من 0');
      inputRef.current?.focus();
      return;
    }
    if (isOverStock) {
      setError(`المتوفر في المخزون ${number(stockQuantity)} فقط`);
      inputRef.current?.focus();
      inputRef.current?.select();
      return;
    }
    onConfirm?.(parsedQty);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose?.();
    }
  };

  return (
    <div
      role="presentation"
      className={MODAL_OVERLAY_CLS}
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full max-w-sm ${MODAL_PANEL_CLS}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-primary text-primary-foreground">
              <Asterisk className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-foreground">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Body — strictly minimal: name, stock, quantity input */}
        <div className="space-y-4 px-4 py-4">
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-muted/50 px-3.5 py-2.5">
            <p className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">
              {pendingMode ? 'المنتج القادم' : productName || '—'}
            </p>
            {pendingMode ? (
              <span className="shrink-0 text-xs font-medium text-muted-foreground">
                قبل المسح أو النقر
              </span>
            ) : isService ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
                <InfinityIcon className="h-3 w-3" strokeWidth={1.75} /> خدمة
              </span>
            ) : isBundle ? (
              <span className="shrink-0 rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
                حزمة
              </span>
            ) : stockQuantity != null ? (
              <span
                className={`num-tabular shrink-0 text-xs font-semibold ${
                  Number(stockQuantity) <= 0 ? 'text-destructive' : 'text-muted-foreground'
                }`}
              >
                {stockLabel}: <strong className="text-foreground">{number(stockQuantity)}</strong>
              </span>
            ) : null}
          </div>

          <div>
            <label htmlFor="multiply-qty-input" className="mb-1.5 block text-xs font-semibold text-muted-foreground">
              الكمية
            </label>
            <div className="relative flex items-center" dir="ltr">
              <span className="pointer-events-none absolute start-4 text-xl font-semibold text-muted-foreground">
                ×
              </span>
              <input
                id="multiply-qty-input"
                ref={inputRef}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={raw}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '' || /^\d+$/.test(val)) {
                    setRaw(val);
                    setError('');
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder="0"
                className={`num-tabular h-14 w-full rounded-[var(--radius-card)] border-2 bg-card px-10 text-center text-3xl font-bold text-foreground transition-colors focus:outline-none focus:ring-2 ${
                  isOverStock || error
                    ? 'border-destructive focus:border-destructive focus:ring-destructive/25'
                    : 'border-input focus:border-ring focus:ring-ring/30'
                }`}
              />
            </div>
            {(error || isOverStock) && (
              <p className="mt-1.5 text-xs font-semibold text-destructive">
                {error || `المتوفر في المخزون ${number(stockQuantity)} فقط`}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/35 px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <kbd dir="ltr" className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
              Enter
            </kbd>
            <kbd dir="ltr" className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
              Esc
            </kbd>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-4 py-1.5 text-xs font-semibold`}
            >
              إلغاء
            </button>
            <GlowButton
              type="submit"
              disabled={isOverStock}
              className="min-h-9 px-5 py-1.5 text-xs font-bold"
            >
              {confirmLabel}
            </GlowButton>
          </div>
        </div>
      </form>
    </div>
  );
}
