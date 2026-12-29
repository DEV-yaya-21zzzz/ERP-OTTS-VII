import { useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, PackagePlus, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  ALERT_ERROR_CLS,
  ALERT_WARNING_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';
import MultiplyQtyModal from './MultiplyQtyModal';

/**
 * Rapid "Sell & Add" modal triggered directly from POS when a scanned barcode is missing.
 * Only name and sale price are required; the product is flagged needs_review until approved by a manager.
 */
export default function QuickProductModal({
  initialBarcode = '',
  initialCategory = '',
  initialIsService = false,
  onClose,
  onCreated,
}) {
  const [form, setForm] = useState({
    name: '',
    barcode: initialBarcode,
    sell_price: '',
    buy_price: '',
    stock_quantity: initialIsService ? '0' : '1',
    category: initialCategory,
    location: '',
    is_service: Boolean(initialIsService),
  });
  const [showMore, setShowMore] = useState(Boolean(initialCategory || initialIsService));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [multiplyOpen, setMultiplyOpen] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const handleModalKeyDown = (e) => {
    if (multiplyOpen || form.is_service || saving) return;
    if ((e.key === '*' || e.code === 'NumpadMultiply') && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      setMultiplyOpen(true);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('اسم المنتج مطلوب');
      return;
    }
    const price = Number(form.sell_price);
    if (!Number.isFinite(price) || price < 0 || form.sell_price === '') {
      setError('سعر البيع مطلوب ويجب أن يكون رقماً موجباً');
      return;
    }
    setSaving(true);
    try {
      const created = await api.products.create({
        name: form.name.trim(),
        barcode: form.barcode.trim(),
        sell_price: price,
        buy_price: Number(form.buy_price) || 0,
        stock_quantity: form.is_service ? 0 : Math.max(0, Math.round(Number(form.stock_quantity) || 1)),
        min_stock: form.is_service ? 0 : 5,
        category: form.category.trim(),
        location: form.location.trim(),
        is_service: Boolean(form.is_service),
        needs_review: true,
      });
      onCreated?.(created);
    } catch (err) {
      if (err.message?.includes('مستخدم بالفعل')) {
        setError(err.message);
      } else {
        setError(err.message || 'تعذر إضافة المنتج');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !saving && onClose?.()}>
      <form
        onSubmit={save}
        onKeyDown={handleModalKeyDown}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md ${MODAL_PANEL_CLS}`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <h3 className="text-base font-bold text-foreground">
              {form.is_service ? 'إضافة خدمة سريعة' : 'بيع وأضف — منتج سريع'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className={ALERT_WARNING_CLS}>
            <span className="text-xs font-medium">
              سيُضاف العنصر بعلامة <strong>«يحتاج مراجعة»</strong> حتى يعتمده المدير لاحقاً في قسم المنتجات.
            </span>
          </div>
          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

          <div>
            <label className={LABEL_CLS}>الاسم *</label>
            <input
              autoFocus
              required
              value={form.name}
              onChange={set('name')}
              placeholder={form.is_service ? 'مثال: تعبئة رصيد فليكسي' : 'مثال: ماء معدني 1.5 لتر'}
              className={INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>سعر البيع (دج) *</label>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.sell_price}
                onChange={set('sell_price')}
                placeholder="0.00"
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>الباركود</label>
              <input
                value={form.barcode}
                onChange={set('barcode')}
                className={`${INPUT_CLS} num-tabular font-mono`}
                dir="ltr"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-transparent px-3 py-2 text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              checked={form.is_service}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  is_service: e.target.checked,
                  category: e.target.checked && !prev.category ? 'الخدمات الإلكترونية' : prev.category,
                }))
              }
              className="h-4 w-4 rounded border-border accent-primary"
            />
            خدمة إلكترونية / غير مخزنية (تظهر في لوحة «خدمات / ∞»)
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              {showMore ? <ChevronUp className="h-4 w-4" strokeWidth={1.75} /> : <ChevronDown className="h-4 w-4" strokeWidth={1.75} />}
              {showMore ? 'إخفاء الحقول الاختيارية' : 'حقول اختيارية (الكمية، التكلفة، الفئة، الموقع)'}
            </button>
            {!form.is_service && (
              <button
                type="button"
                onClick={() => setMultiplyOpen(true)}
                title="تحديد الكمية الأولية (*)"
                className="num-tabular inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-border bg-muted/60 px-2 py-0.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                <kbd dir="ltr" className="font-mono font-bold text-primary">*</kbd>
                <span>الكمية: {form.stock_quantity || '1'}</span>
              </button>
            )}
          </div>

          {showMore && (
            <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-control)] border border-border bg-transparent p-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">الكمية الأولية</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  disabled={form.is_service}
                  value={form.is_service ? '0' : form.stock_quantity}
                  onChange={set('stock_quantity')}
                  className={`${INPUT_CLS} num-tabular min-h-9 text-xs`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">سعر الشراء</label>
                <input type="number" min="0" step="0.01" value={form.buy_price} onChange={set('buy_price')} className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">الفئة</label>
                <input
                  value={form.category}
                  onChange={set('category')}
                  list="otts-quick-categories"
                  placeholder="الخدمات الإلكترونية"
                  className={`${INPUT_CLS} min-h-9 text-xs`}
                />
                <datalist id="otts-quick-categories">
                  <option value="الخدمات الإلكترونية" />
                  <option value="خدمات" />
                  <option value="مواد غذائية" />
                  <option value="إلكترونيات" />
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">الموقع / الرف</label>
                <input value={form.location} onChange={set('location')} placeholder="A-1" className={`${INPUT_CLS} min-h-9 text-xs`} />
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <button type="button" onClick={onClose} className={SECONDARY_BTN_CLS}>إلغاء</button>
          <GlowButton type="submit" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
            إضافة وبيع
          </GlowButton>
        </div>
      </form>

      {multiplyOpen && (
        <MultiplyQtyModal
          title="تحديد الكمية الأولية"
          productName={form.name.trim() || 'منتج جديد'}
          ignoreStockLimit
          initialQty={form.stock_quantity}
          confirmLabel="تعيين"
          onConfirm={(nextQty) => {
            setForm((prev) => ({ ...prev, stock_quantity: String(nextQty) }));
            setMultiplyOpen(false);
          }}
          onClose={() => setMultiplyOpen(false)}
        />
      )}
    </div>
  );
}
