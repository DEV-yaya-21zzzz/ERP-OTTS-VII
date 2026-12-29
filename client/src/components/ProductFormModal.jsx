import { useEffect, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  PackageX,
  ImagePlus,
  ImageOff,
  BadgeCheck,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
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

const EMPTY_FORM = {
  name: '',
  description: '',
  image_url: '',
  buy_price: '',
  sell_price: '',
  half_wholesale_price: '',
  wholesale_price: '',
  wholesale_min_qty: 10,
  stock_quantity: '',
  min_stock: '',
  category: '',
  location: '',
  supplier_id: '',
  barcode: '',
  sku: '',
  unit: 'قطعة',
  expiry_date: '',
  brand_name: '',
  brand_logo: '',
  is_bundle: false,
  is_service: false,
};

function compressImage(file, maxWidth = 480, maxHeight = 480, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('تعذر تحميل الصورة للمعالجة'));
    };
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
  });
}

export function ProductFormFields({
  product = null,
  onSaved,
  onCancel,
  embedded = false,
  initialBarcode = '',
}) {
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    ...product,
    barcode: product?.barcode ?? initialBarcode ?? '',
    supplier_id: product?.supplier_id || '',
    location: product?.location || '',
  });
  const [relations, setRelations] = useState(product?.relations || []);
  const [candidates, setCandidates] = useState([]);
  const [meta, setMeta] = useState({ categories: [], locations: [], suppliers: [] });
  const [advancedOpen, setAdvancedOpen] = useState(Boolean(product?.is_bundle || product?.brand_name || product?.description));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewSrc, setPreviewSrc] = useState(product?.image_url || '');
  const fileInputRef = useRef(null);
  const objectUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  useEffect(() => {
    api.products.meta().then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.is_bundle || candidates.length > 0) return;
    api.products
      .list({ includeFrozen: '1' })
      .then((list) => setCandidates((Array.isArray(list) ? list : []).filter((p) => p.id !== product?.id)))
      .catch(() => setCandidates([]));
  }, [form.is_bundle, candidates.length, product?.id]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setChecked = (key) => (e) => setForm({ ...form, [key]: e.target.checked });

  const updateRelation = (i, patch) =>
    setRelations(relations.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const addRelation = () =>
    setRelations([...relations, { child_product_id: '', quantity: 1, relation_type: 'bundle_item' }]);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (JPG, PNG, WebP…)');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('حجم الصورة يجب أن لا يتجاوز 20 ميغابايت');
      return;
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = URL.createObjectURL(file);
    setPreviewSrc(objectUrlRef.current);
    try {
      const compressedDataUrl = await compressImage(file, 480, 480, 0.78);
      setForm((f) => ({ ...f, image_url: compressedDataUrl }));
    } catch (err) {
      setError(err.message || 'تعذر معالجة الصورة');
    }
  };

  const removeImage = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setPreviewSrc('');
    setForm((f) => ({ ...f, image_url: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleBrandLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressImage(file, 256, 256, 0.85);
      setForm((f) => ({ ...f, brand_logo: compressed }));
    } catch (err) {
      setError(err.message || 'تعذر معالجة الشعار');
    }
  };

  const save = async (e) => {
    e?.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('اسم المنتج مطلوب');
      return;
    }
    if (form.sell_price === '' || form.sell_price === null || !Number.isFinite(Number(form.sell_price)) || Number(form.sell_price) < 0) {
      setError('سعر البيع مطلوب ويجب أن يكون رقماً غير سالب');
      return;
    }
    if (form.is_bundle && relations.some((r) => !r.child_product_id)) {
      setError('يجب اختيار منتج لكل عنصر داخل الحزمة');
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description,
      image_url: form.image_url,
      buy_price: Number(form.buy_price) || 0,
      sell_price: Number(form.sell_price) || 0,
      half_wholesale_price: Number(form.half_wholesale_price) || 0,
      wholesale_price: Number(form.wholesale_price) || 0,
      wholesale_min_qty: Math.max(1, Math.round(Number(form.wholesale_min_qty) || 10)),
      stock_quantity: form.is_service ? 0 : Math.round(Number(form.stock_quantity) || 0),
      min_stock: form.is_service ? 0 : Math.round(Number(form.min_stock) || 0),
      category: String(form.category || '').trim(),
      location: String(form.location || '').trim(),
      supplier_id: form.supplier_id || null,
      barcode: String(form.barcode || '').trim(),
      sku: String(form.sku || '').trim(),
      unit: String(form.unit || 'قطعة').trim() || 'قطعة',
      expiry_date: form.expiry_date || '',
      brand_name: String(form.brand_name || '').trim(),
      brand_logo: form.brand_logo || '',
      is_bundle: !!form.is_bundle,
      is_service: !!form.is_service,
    };
    if (payload.is_bundle) payload.relations = relations;

    setSaving(true);
    try {
      const saved = product?.id
        ? await api.products.update(product.id, payload)
        : await api.products.create(payload);
      if (embedded && !product?.id) {
        setForm({ ...EMPTY_FORM });
        setPreviewSrc('');
        setRelations([]);
      }
      onSaved?.(saved);
    } catch (err) {
      setError(err.message || 'تعذر حفظ المنتج');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className={embedded ? 'space-y-4' : 'space-y-4 px-6 py-5'}>
      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {/* Essential fields — only name and sell price are required */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={LABEL_CLS}>اسم المنتج *</label>
          <input
            required
            value={form.name}
            onChange={set('name')}
            className={INPUT_CLS}
            placeholder="مثال: زيت المائدة 5 لتر"
          />
        </div>

        <div>
          <label className={LABEL_CLS}>الباركود</label>
          <input
            value={form.barcode}
            onChange={set('barcode')}
            className={`${INPUT_CLS} font-mono placeholder:font-sans placeholder:tracking-normal`}
            dir="auto"
            placeholder="امسح أو أدخل الرمز (أو اتركه فارغاً لتوليده لاحقاً)"
          />
        </div>

        <div>
          <label className={LABEL_CLS}>سعر البيع (دج) *</label>
          <input
            required
            type="number"
            min="0"
            step="0.01"
            value={form.sell_price}
            onChange={set('sell_price')}
            className={`${INPUT_CLS} num-tabular`}
            placeholder="0.00"
          />
        </div>

        <div>
          <label className={LABEL_CLS}>سعر الشراء (دج)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.buy_price}
            onChange={set('buy_price')}
            className={`${INPUT_CLS} num-tabular`}
            placeholder="0.00"
          />
        </div>

        <div>
          <label className={LABEL_CLS}>الكمية في المخزون</label>
          <input
            type="number"
            min="0"
            step="1"
            value={form.is_service ? 0 : form.stock_quantity}
            onChange={set('stock_quantity')}
            disabled={form.is_service}
            className={`${INPUT_CLS} num-tabular`}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>الفئة</label>
          <input
            value={form.category}
            onChange={set('category')}
            list="otts-category-options"
            className={INPUT_CLS}
            placeholder="مواد غذائية، إلكترونيات…"
          />
          <datalist id="otts-category-options">
            {['الخدمات الإلكترونية', 'خدمات', 'صيانة', 'مواد غذائية', 'مشروبات', 'تنظيف', 'قرطاسية', 'إلكترونيات']
              .concat(meta.categories || [])
              .filter((c, i, a) => a.indexOf(c) === i)
              .map((c) => (
                <option key={c} value={c} />
              ))}
          </datalist>
        </div>

        <div>
          <label className={LABEL_CLS}>وحدة القياس</label>
          <select value={form.unit || 'قطعة'} onChange={set('unit')} className={INPUT_CLS}>
            <option value="قطعة">قطعة</option>
            <option value="كغ">كيلوغرام (كغ)</option>
            <option value="لتر">لتر</option>
            <option value="حزمة">حزمة</option>
            <option value="علبة">علبة</option>
            <option value="متر">متر</option>
          </select>
        </div>

        <div>
          <label className={LABEL_CLS}>الحد الأدنى للتنبيه</label>
          <input
            type="number"
            min="0"
            step="1"
            value={form.is_service ? 0 : form.min_stock}
            onChange={set('min_stock')}
            disabled={form.is_service}
            className={`${INPUT_CLS} num-tabular`}
            placeholder="مثال: 5"
          />
        </div>

        <div>
          <label className={LABEL_CLS}>الموقع / الرف</label>
          <input
            value={form.location}
            onChange={set('location')}
            list="otts-location-options"
            className={INPUT_CLS}
            placeholder="مثال: الممر B · الرف 3"
          />
          <datalist id="otts-location-options">
            {(meta.locations || []).map((loc) => (
              <option key={loc} value={loc} />
            ))}
          </datalist>
        </div>

        <div>
          <label className={LABEL_CLS}>المورد</label>
          <select value={form.supplier_id || ''} onChange={set('supplier_id')} className={INPUT_CLS}>
            <option value="">بدون مورد محدد</option>
            {(meta.suppliers || []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={LABEL_CLS}>تاريخ انتهاء الصلاحية</label>
          <input
            type="date"
            value={form.expiry_date || ''}
            onChange={set('expiry_date')}
            className={INPUT_CLS}
          />
        </div>
      </div>

      {Number(form.buy_price) > 0 && Number(form.sell_price) > 0 && Number(form.sell_price) < Number(form.buy_price) && (
        <div className={ALERT_WARNING_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>تنبيه: سعر البيع أقل من سعر الشراء — سيتم البيع بالخسارة!</span>
        </div>
      )}

      {/* Product image (compressed thumbnail <= 480px) */}
      <div>
        <label className={LABEL_CLS}>صورة المنتج (تُضغط تلقائياً لتسريع القائمة)</label>
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-dashed border-border bg-transparent">
            {previewSrc ? (
              <img src={previewSrc} alt="معاينة المنتج" className="h-full w-full object-cover" />
            ) : (
              <ImageOff className="h-6 w-6 text-muted-foreground" strokeWidth={1.75} />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted">
              <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
              {previewSrc ? 'تغيير الصورة' : 'اختيار صورة'}
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
            </label>
            {previewSrc && (
              <button type="button" onClick={removeImage} className="text-start text-xs font-medium text-destructive hover:underline">
                حذف الصورة
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Fields */}
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-transparent">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-foreground hover:bg-transparent"
        >
          <span>خيارات متقدمة (الوصف، الجملة، الماركة، SKU، الحزم والخدمات)</span>
          {advancedOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> : <ChevronDown className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />}
        </button>

        {advancedOpen && (
          <div className="space-y-4 border-t border-border p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>الوصف</label>
                <textarea
                  value={form.description}
                  onChange={set('description')}
                  rows={2}
                  className={`${INPUT_CLS} min-h-20 resize-none`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>رمز الصنف (SKU)</label>
                <input value={form.sku || ''} onChange={set('sku')} className={`${INPUT_CLS} font-mono`} dir="ltr" placeholder="PRD-001" />
              </div>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                  <input type="checkbox" checked={!!form.is_service} onChange={setChecked('is_service')} className="h-4 w-4 accent-primary" />
                  هذا المنتج خدمة (بدون مخزون)
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                  <input type="checkbox" checked={!!form.is_bundle} onChange={setChecked('is_bundle')} className="h-4 w-4 accent-primary" />
                  هذا المنتج حزمة (تجميعة)
                </label>
              </div>
            </div>

            {!form.is_service && (
              <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-control)] border border-border bg-card p-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">سعر نصف الجملة</label>
                  <input type="number" min="0" step="0.01" value={form.half_wholesale_price || ''} onChange={set('half_wholesale_price')} className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">سعر الجملة</label>
                  <input type="number" min="0" step="0.01" value={form.wholesale_price || ''} onChange={set('wholesale_price')} className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">أدنى كمية للجملة</label>
                  <input type="number" min="1" step="1" value={form.wholesale_min_qty ?? 10} onChange={set('wholesale_min_qty')} className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
                </div>
              </div>
            )}

            <div className="rounded-[var(--radius-control)] border border-border bg-card p-3">
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-foreground">
                <BadgeCheck className="h-4 w-4 text-primary" strokeWidth={1.75} /> العلامة التجارية
              </p>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-dashed border-border bg-transparent">
                  {form.brand_logo ? (
                    <img src={form.brand_logo} alt="شعار العلامة" className="h-full w-full object-contain" />
                  ) : (
                    <ImageOff className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                  )}
                </div>
                <input value={form.brand_name} onChange={set('brand_name')} className={`${INPUT_CLS} min-h-9 flex-1 text-xs`} placeholder="اسم الماركة" />
                <label className="cursor-pointer rounded-[var(--radius-control)] border border-border bg-muted px-3 py-1.5 text-xs font-semibold hover:opacity-90">
                  شعار
                  <input type="file" accept="image/*" onChange={handleBrandLogo} className="hidden" />
                </label>
              </div>
            </div>

            {form.is_bundle && (
              <div className="rounded-[var(--radius-control)] border border-border bg-card p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-foreground">مكونات الحزمة والملحقات</p>
                  <button
                    type="button"
                    onClick={addRelation}
                    className="flex items-center gap-1 rounded-[var(--radius-control)] bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.75} /> إضافة مكون
                  </button>
                </div>
                <div className="space-y-2">
                  {relations.length === 0 && (
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                      <PackageX className="h-4 w-4" strokeWidth={1.75} /> لا توجد مكونات بعد.
                    </p>
                  )}
                  {relations.map((r, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <select
                        value={r.child_product_id}
                        onChange={(e) => updateRelation(i, { child_product_id: e.target.value })}
                        className="min-w-0 flex-1 rounded-[var(--radius-control)] border border-input bg-card px-2 py-1.5 text-xs text-foreground"
                      >
                        <option value="">اختر منتجاً…</option>
                        {candidates.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={r.quantity}
                        onChange={(e) => updateRelation(i, { quantity: Number(e.target.value) || 1 })}
                        className="num-tabular w-16 rounded-[var(--radius-control)] border border-input bg-card px-2 py-1.5 text-xs text-foreground"
                      />
                      <select
                        value={r.relation_type}
                        onChange={(e) => updateRelation(i, { relation_type: e.target.value })}
                        className="rounded-[var(--radius-control)] border border-input bg-card px-2 py-1.5 text-xs text-foreground"
                      >
                        <option value="bundle_item">مكون</option>
                        <option value="accessory">ملحق</option>
                      </select>
                      <button type="button" onClick={() => setRelations(relations.filter((_, idx) => idx !== i))} className="p-1.5 text-destructive">
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className={`flex items-center justify-end gap-3 ${embedded ? 'pt-2' : 'border-t border-border pt-4'}`}>
        {onCancel && (
          <button type="button" onClick={onCancel} className={SECONDARY_BTN_CLS}>
            إلغاء
          </button>
        )}
        <GlowButton type="submit" disabled={saving}>
          {saving ? 'جاري الحفظ…' : product?.id ? 'حفظ التعديلات' : 'حفظ المنتج'}
        </GlowButton>
      </div>
    </form>
  );
}

export default function ProductFormModal({ product, onClose, onSaved }) {
  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`max-h-[90vh] w-full max-w-2xl overflow-y-auto ${MODAL_PANEL_CLS}`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-lg font-bold text-foreground">
            {product?.id ? 'تعديل المنتج' : 'إضافة منتج جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
        <ProductFormFields product={product} onSaved={onSaved} onCancel={onClose} />
      </div>
    </div>
  );
}
