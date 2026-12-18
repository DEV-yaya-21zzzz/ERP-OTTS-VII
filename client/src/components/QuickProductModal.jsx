import { useState } from 'react';
import { Loader2, PackagePlus, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';

/**
 * Rapid product creation modal triggered directly from POS when a scanned barcode is missing.
 */
export default function QuickProductModal({ initialBarcode = '', onClose, onCreated }) {
  const [form, setForm] = useState({
    name: '',
    barcode: initialBarcode,
    buy_price: '',
    sell_price: '',
    stock_quantity: '10',
    category: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('اسم المنتج مطلوب');
      return;
    }
    setSaving(true);
    try {
      const created = await api.products.create({
        name: form.name.trim(),
        barcode: form.barcode.trim(),
        buy_price: Number(form.buy_price) || 0,
        sell_price: Number(form.sell_price) || 0,
        stock_quantity: Math.max(0, Math.round(Number(form.stock_quantity) || 0)),
        min_stock: 5,
        category: form.category.trim(),
      });
      onCreated?.(created);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={MODAL_OVERLAY_CLS} onClick={() => !saving && onClose?.()}>
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-primary" />
            <h3 className="text-base font-bold text-foreground">إضافة منتج سريع إلى المخزون والسلة</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
          <div>
            <label className={LABEL_CLS}>اسم المنتج *</label>
            <input
              autoFocus
              required
              value={form.name}
              onChange={set('name')}
              placeholder="مثال: فأرة لاسلكية"
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>الباركود</label>
              <input value={form.barcode} onChange={set('barcode')} className={`${INPUT_CLS} num-tabular font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>الفئة</label>
              <input value={form.category} onChange={set('category')} placeholder="إلكترونيات" className={INPUT_CLS} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={LABEL_CLS}>سعر الشراء</label>
              <input type="number" min="0" step="0.01" value={form.buy_price} onChange={set('buy_price')} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>سعر البيع *</label>
              <input required type="number" min="0" step="0.01" value={form.sell_price} onChange={set('sell_price')} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>الكمية</label>
              <input type="number" min="0" step="1" value={form.stock_quantity} onChange={set('stock_quantity')} className={`${INPUT_CLS} num-tabular`} />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
          <button type="button" onClick={onClose} className={SECONDARY_BTN_CLS}>إلغاء</button>
          <GlowButton type="submit" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            إنشاء وإضافة للسلة
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
