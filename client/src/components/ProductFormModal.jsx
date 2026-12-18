import { useEffect, useRef, useState } from 'react';
import { X, Plus, Trash2, PackageX, ImagePlus, ImageOff, BadgeCheck, AlertTriangle } from 'lucide-react';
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
  barcode: '',
  sku: '',
  unit: 'قطعة',
  expiry_date: '',
  brand_name: '',
  brand_logo: '',
  is_bundle: false,
  is_service: false,
};

function compressImage(file, maxWidth = 1024, maxHeight = 1024, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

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

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('تعذر تحميل الصورة للمعالجة'));
    };
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
  });
}

export default function ProductFormModal({ product, onClose, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY_FORM, ...product });
  const [relations, setRelations] = useState(product?.relations || []);
  const [candidates, setCandidates] = useState([]);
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
    api.products
      .list({ includeFrozen: '1' })
      .then((list) => setCandidates(list.filter((p) => p.id !== product?.id)))
      .catch(() => setCandidates([]));
  }, [product?.id]);

  const categories = [...new Set(candidates.map((c) => c.category).filter(Boolean))];

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setChecked = (key) => (e) => setForm({ ...form, [key]: e.target.checked });

  const updateRelation = (i, patch) =>
    setRelations(relations.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const addRelation = () =>
    setRelations([
      ...relations,
      { child_product_id: '', quantity: 1, relation_type: 'bundle_item' },
    ]);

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
      const compressedDataUrl = await compressImage(file);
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
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (JPG, PNG, WebP…)');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('حجم الشعار يجب أن لا يتجاوز 20 ميغابايت');
      return;
    }
    try {
      const compressed = await compressImage(file, 256, 256, 0.9);
      setForm((f) => ({ ...f, brand_logo: compressed }));
    } catch (err) {
      setError(err.message || 'تعذر معالجة الشعار');
    }
  };

  const removeBrandLogo = () => setForm((f) => ({ ...f, brand_logo: '' }));

  const save = async () => {
    setError('');
    if (!form.name.trim()) {
      setError('اسم المنتج مطلوب');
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
      stock_quantity: Number(form.stock_quantity) || 0,
      min_stock: Number(form.min_stock) || 0,
      category: form.category.trim(),
      barcode: form.barcode.trim(),
      sku: form.sku.trim(),
      unit: form.unit?.trim() || 'قطعة',
      expiry_date: form.expiry_date,
      brand_name: form.brand_name.trim(),
      brand_logo: form.brand_logo,
      is_bundle: !!form.is_bundle,
      is_service: !!form.is_service,
    };
    if (payload.is_bundle) payload.relations = relations;

    setSaving(true);
    try {
      if (product) await api.products.update(product.id, payload);
      else await api.products.create(payload);
      onSaved();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <div className={MODAL_OVERLAY_CLS}>
      <div className={`max-h-[90vh] w-full max-w-lg overflow-y-auto ${MODAL_PANEL_CLS}`}>
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-bold text-foreground">
            {product ? 'تعديل المنتج' : 'إضافة منتج جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div>
            <label className={LABEL_CLS}>اسم المنتج *</label>
            <input
              value={form.name}
              onChange={set('name')}
              className={INPUT_CLS}
              placeholder="مثال: لوحة مفاتيح ميكانيكية"
            />
          </div>

          <div>
            <label className={LABEL_CLS}>الوصف</label>
            <textarea
              value={form.description}
              onChange={set('description')}
              rows={2}
              className={`${INPUT_CLS} min-h-20 resize-none`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>الفئة</label>
              <input
                value={form.category}
                onChange={set('category')}
                list="category-options"
                className={INPUT_CLS}
                placeholder="مثال: خدمات"
              />
              <datalist id="category-options">
                {['خدمات', 'صيانة', 'طباعة', 'قرطاسية', 'كتب', 'برمجيات', 'إلكترونيات']
                  .concat(categories)
                  .filter((c, i, a) => a.indexOf(c) === i)
                  .map((c) => (
                    <option key={c} value={c} />
                  ))}
              </datalist>
            </div>
            <div>
              <label className={LABEL_CLS}>الباركود</label>
              <input
                value={form.barcode}
                onChange={set('barcode')}
                className={INPUT_CLS}
                placeholder="امسح أو أدخل الرمز"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>رمز الصنف (SKU)</label>
              <input
                value={form.sku || ''}
                onChange={set('sku')}
                className={`${INPUT_CLS} font-mono`}
                placeholder="مثال: PRD-001"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>وحدة القياس</label>
              <select value={form.unit || 'قطعة'} onChange={set('unit')} className={INPUT_CLS}>
                <option value="قطعة">قطعة</option>
                <option value="علبة">علبة</option>
                <option value="كغ">كيلوغرام (كغ)</option>
                <option value="لتر">لتر</option>
                <option value="متر">متر</option>
                <option value="حزمة">حزمة</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
              <BadgeCheck className="h-4 w-4 text-primary" strokeWidth={1.75} /> العلامة التجارية
            </p>
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-card">
                {form.brand_logo ? (
                  <img
                    src={form.brand_logo}
                    alt="شعار العلامة التجارية"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <ImageOff className="h-6 w-6 text-muted-foreground" strokeWidth={1.75} />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <input
                  value={form.brand_name}
                  onChange={set('brand_name')}
                  className={INPUT_CLS}
                  placeholder="اسم الماركة"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted">
                    <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
                    {form.brand_logo ? 'تغيير الشعار' : 'رفع شعار الماركة'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleBrandLogo}
                      className="hidden"
                    />
                  </label>
                  {form.brand_logo && (
                    <button
                      type="button"
                      onClick={removeBrandLogo}
                      className="text-xs font-medium text-destructive hover:underline"
                    >
                      حذف
                    </button>
                  )}
                  <p className="text-xs text-muted-foreground">
                    يظهر في الفاتورة المطبوعة
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>صورة المنتج</label>
            <div className="flex items-center gap-4">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/40">
                {previewSrc ? (
                  <img
                    src={previewSrc}
                    alt="معاينة المنتج"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageOff className="h-8 w-8 text-muted-foreground" strokeWidth={1.75} />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted">
                  <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
                  {previewSrc ? 'تغيير الصورة' : 'اختيار صورة'}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFile}
                    className="hidden"
                  />
                </label>
                {previewSrc && (
                  <button
                    type="button"
                    onClick={removeImage}
                    className="text-start text-xs font-medium text-destructive hover:underline"
                  >
                    حذف الصورة
                  </button>
                )}
                <p className="text-xs text-muted-foreground">
                  تُحفظ محلياً في SQLite وتعمل بالكامل دون إنترنت
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>سعر الشراء (دج)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.buy_price}
                onChange={set('buy_price')}
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>سعر البيع بالتجزئة (دج)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.sell_price}
                onChange={set('sell_price')}
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
          </div>

          {Number(form.buy_price) > 0 && Number(form.sell_price) > 0 && Number(form.sell_price) < Number(form.buy_price) && (
            <div className={ALERT_WARNING_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>تنبيه: سعر البيع أقل من سعر الشراء — سيتم البيع بالخسارة!</span>
            </div>
          )}

          {!form.is_service && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-muted/35 p-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">سعر نصف الجملة</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.half_wholesale_price || ''}
                  onChange={set('half_wholesale_price')}
                  placeholder="0"
                  className={`${INPUT_CLS} min-h-9 num-tabular text-xs`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">سعر الجملة</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.wholesale_price || ''}
                  onChange={set('wholesale_price')}
                  placeholder="0"
                  className={`${INPUT_CLS} min-h-9 num-tabular text-xs`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">أدنى كمية للجملة</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.wholesale_min_qty ?? 10}
                  onChange={set('wholesale_min_qty')}
                  className={`${INPUT_CLS} min-h-9 num-tabular text-xs`}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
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
              {form.is_service && (
                <p className="mt-1 text-xs text-success">
                  خدمة — متوفرة دائماً بدون تتبع مخزون
                </p>
              )}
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
              <p className="mt-1 text-xs text-muted-foreground">
                عند الوصول لهذا الحد يظهر تنبيه انخفاض المخزون
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>تاريخ انتهاء الصلاحية</label>
              <input
                type="date"
                value={form.expiry_date}
                onChange={set('expiry_date')}
                className={INPUT_CLS}
              />
            </div>
            <div className="flex flex-col items-start justify-end gap-2.5 pb-1">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={!!form.is_service}
                  onChange={setChecked('is_service')}
                  className="h-4 w-4 rounded accent-primary"
                />
                هذا المنتج خدمة (بدون مخزون)
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={!!form.is_bundle}
                  onChange={setChecked('is_bundle')}
                  className="h-4 w-4 rounded accent-primary"
                />
                هذا المنتج حزمة (تجميعة)
              </label>
            </div>
          </div>

          {form.is_bundle && (
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">مكونات الحزمة والملحقات</p>
                <button
                  type="button"
                  onClick={addRelation}
                  className="flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} /> إضافة مكون
                </button>
              </div>
              <p className="mb-3 text-xs text-muted-foreground">
                عند بيع الحزمة يتم خصم مخزون العناصر من نوع <b>مكون حزمة</b> فقط، بينما تُسجل الملحقات دون خصم.
              </p>
              <div className="space-y-2">
                {relations.length === 0 && (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <PackageX className="h-4 w-4" strokeWidth={1.75} /> لا توجد مكونات بعد — أضف عنصراً واحداً على الأقل.
                  </p>
                )}
                {relations.map((r, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <select
                      value={r.child_product_id}
                      onChange={(e) => updateRelation(i, { child_product_id: e.target.value })}
                      className="min-w-0 flex-1 rounded-xl border border-input bg-card px-2.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="">اختر منتجاً…</option>
                      {candidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.is_bundle ? '(حزمة)' : ''}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={r.quantity}
                      onChange={(e) => updateRelation(i, { quantity: Number(e.target.value) || 1 })}
                      className="num-tabular w-16 rounded-xl border border-input bg-card px-2 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      title="الكمية"
                    />
                    <select
                      value={r.relation_type}
                      onChange={(e) => updateRelation(i, { relation_type: e.target.value })}
                      className="rounded-xl border border-input bg-card px-2.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="bundle_item">مكون حزمة</option>
                      <option value="accessory">ملحق</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setRelations(relations.filter((_, idx) => idx !== i))}
                      aria-label="حذف المكون"
                      className="rounded-xl p-2 text-destructive hover:bg-[var(--destructive-soft)]"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border px-6 py-4">
          <button type="button" onClick={onClose} className={SECONDARY_BTN_CLS}>
            إلغاء
          </button>
          <GlowButton onClick={save} disabled={saving}>
            {saving ? 'جاري الحفظ…' : product ? 'حفظ التعديلات' : 'إنشاء المنتج'}
          </GlowButton>
        </div>
      </div>
    </div>
  );
}
