import { useState } from 'react';
import { AlertTriangle, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../lib/api';
import { number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';

const REASONS = [
  { id: 'adjustment', label: 'تعديل إداري / تسوية' },
  { id: 'inventory_count', label: 'جرد فعلي للمخزون' },
  { id: 'damage', label: 'تلف / كسر / انتهاء صلاحية' },
  { id: 'loss', label: 'فقدان / عجز' },
  { id: 'restock', label: 'إدخال يدوي إضافي' },
];

export default function StockAdjustModal({ product, onClose, onSaved }) {
  const [newQty, setNewQty] = useState(String(product.stock_quantity ?? 0));
  const [reason, setReason] = useState('adjustment');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const cur = Number(product.stock_quantity) || 0;
  const target = Math.round(Number(newQty) || 0);
  const delta = target - cur;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.products.adjust(product.id, { new_qty: target, reason, note: note.trim() });
      onSaved?.();
    } catch (err) {
      setError(err.message || 'تعذر تحديث المخزون');
      setBusy(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-foreground">تعديل / جرد المخزون</h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {error && (
            <div className={ALERT_ERROR_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-[var(--radius-control)] border border-border bg-transparent p-3.5 text-xs">
            <p className="font-semibold text-foreground">{product.name}</p>
            <p className="num-tabular mt-1 text-muted-foreground">
              الكمية الحالية: <strong className="text-foreground">{number(cur)}</strong> {product.unit || 'قطعة'}
            </p>
          </div>

          <div>
            <label className={LABEL_CLS}>الكمية الفعلية الجديدة</label>
            <input
              type="number"
              required
              autoFocus
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              className={`${INPUT_CLS} num-tabular text-center text-lg font-semibold`}
            />
            <p className="num-tabular mt-1.5 text-xs text-muted-foreground">
              الفرق المسجل في سجل الحركات:{' '}
              <span className={delta >= 0 ? 'font-semibold text-success' : 'font-semibold text-destructive'}>
                {delta > 0 ? `+${number(delta)}` : number(delta)}
              </span>
            </p>
          </div>

          <div>
            <label className={LABEL_CLS}>سبب التعديل</label>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT_CLS}>
              {REASONS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL_CLS}>ملاحظة (اختياري)</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: جرد نهاية الشهر"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-4 py-3">
          <button type="button" disabled={busy} onClick={onClose} className={SECONDARY_BTN_CLS}>
            إلغاء
          </button>
          <GlowButton type="submit" disabled={busy || delta === 0}>
            {busy ? 'جارٍ الحفظ…' : 'اعتماد التعديل'}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
