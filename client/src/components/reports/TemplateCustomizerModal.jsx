import { useState } from 'react';
import { Loader2, Palette, Save, X } from 'lucide-react';
import { api } from '../../lib/api';
import { buildSampleDocument, TEMPLATE_CATEGORY_META } from '../../lib/invoiceTemplateMeta';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../../lib/ui';
import GlowButton from '../GlowButton';
import InvoiceTemplateRenderer from '../invoices/InvoiceTemplateRenderer';

const TOGGLE_FIELDS = [
  { key: 'showLogo', label: 'إظهار شعار المتجر' },
  { key: 'showLegalIds', label: 'الحقول الجبائية (RC / NIF / NIS / AI)' },
  { key: 'showCustomerFiscal', label: 'بيانات الزبون الجبائية' },
  { key: 'showUnitColumn', label: 'عمود الوحدة (قطعة/علبة)' },
  { key: 'showSkuColumn', label: 'عمود الرمز SKU' },
  { key: 'showTaxBreakdown', label: 'تفصيل TVA والطابع الجبائي' },
  { key: 'showAmountInWords', label: 'المبلغ بالحروف (AR/FR)' },
  { key: 'showPaymentBlock', label: 'ملخص طريقة الدفع' },
  { key: 'showSignatureBox', label: 'خانة التوقيع' },
  { key: 'showStampBox', label: 'خانة الختم' },
  { key: 'showValidityBanner', label: 'شريط صلاحية الدوفيز' },
  { key: 'showBudgetBar', label: 'شريط الميزانية (تجهيز الجملة)' },
  { key: 'showChecklistColumn', label: 'عمود قائمة التحقق [✓]' },
  { key: 'showBarcodeRef', label: 'الباركود المرجعي (Code 128)' },
  { key: 'showIntegrityFooter', label: 'بصمة التحقق (SN / HMAC)' },
];

export default function TemplateCustomizerModal({ sourceTemplate, editMode = false, sampleInvoice = null, onClose, onSaved }) {
  const [name, setName] = useState(
    editMode ? sourceTemplate.name : `${sourceTemplate.nameAr || sourceTemplate.name} (نسخة مخصصة)`
  );
  const [category, setCategory] = useState(sourceTemplate.category || 'modern');
  const [cfg, setCfg] = useState({ ...sourceTemplate.config });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const previewDoc = sampleInvoice || buildSampleDocument(category);
  const isThermal = category === 'thermal';

  const setField = (key, val) => setCfg((prev) => ({ ...prev, [key]: val }));

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('أدخل اسماً للقالب المخصص');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const saved = editMode
        ? await api.invoiceTemplates.update(sourceTemplate.id, { name: name.trim(), category, config: cfg })
        : await api.invoiceTemplates.create({
            base_preset_id: sourceTemplate.base_preset_id || sourceTemplate.id,
            name: name.trim(),
            category,
            config: cfg,
          });
      onSaved?.(saved);
    } catch (err) {
      setError(err.message || 'تعذر حفظ القالب');
      setBusy(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-6xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <div>
              <h2 className="text-base font-bold text-foreground">
                {editMode ? 'تعديل القالب المخصص' : 'نسخ وتخصيص قالب فاتورة'}
              </h2>
              <p className="text-xs text-muted-foreground">التغييرات تنعكس مباشرة في المعاينة وفي محرك PDFKit</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 overflow-hidden lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 overflow-y-auto border-b border-border p-4 lg:col-span-5 lg:border-b-0 lg:border-e">
            {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

            <div>
              <label className={LABEL_CLS}>اسم القالب</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLS} maxLength={80} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>التصنيف</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
                  {TEMPLATE_CATEGORY_META.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>نمط الترويسة</label>
                <select value={cfg.headerStyle} onChange={(e) => setField('headerStyle', e.target.value)} className={INPUT_CLS}>
                  <option value="split">منقسم</option>
                  <option value="centered">متمركز</option>
                  <option value="banner-solid">شريط ملوّن صلب</option>
                  <option value="banner-tint">شريط فاتح</option>
                  <option value="minimal-line">خط رفيع</option>
                  <option value="logo-left-title-right">شعار + عنوان</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>نمط الجدول</label>
                <select value={cfg.tableStyle} onChange={(e) => setField('tableStyle', e.target.value)} className={INPUT_CLS}>
                  <option value="minimal-horizontal">خطوط أفقية</option>
                  <option value="striped">صفوف متناوبة</option>
                  <option value="bordered">مؤطّر بالكامل</option>
                  <option value="header-solid">رأس ملوّن صلب</option>
                  <option value="header-tint">رأس فاتح</option>
                  <option value="grid-compact">شبكة مضغوطة</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>حجم الخط ({Math.round((cfg.fontScale || 1) * 100)}%)</label>
                <input
                  type="range"
                  min="0.85"
                  max="1.15"
                  step="0.05"
                  value={cfg.fontScale || 1}
                  onChange={(e) => setField('fontScale', Number(e.target.value))}
                  className="mt-3 w-full accent-[var(--primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">اللون الأساسي</label>
                <input type="color" value={cfg.primaryColor} onChange={(e) => setField('primaryColor', e.target.value)} className="h-10 w-full cursor-pointer rounded-[var(--radius-control)] border border-input bg-card p-1" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">لون الخلفية</label>
                <input type="color" value={cfg.accentColor} onChange={(e) => setField('accentColor', e.target.value)} className="h-10 w-full cursor-pointer rounded-[var(--radius-control)] border border-input bg-card p-1" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">لون الحدود</label>
                <input type="color" value={cfg.borderColor} onChange={(e) => setField('borderColor', e.target.value)} className="h-10 w-full cursor-pointer rounded-[var(--radius-control)] border border-input bg-card p-1" />
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>العلامة المائية (اختياري)</label>
              <input value={cfg.watermarkText || ''} onChange={(e) => setField('watermarkText', e.target.value)} placeholder="مثال: DEVIS / GROS / PROFORMA" className={INPUT_CLS} maxLength={32} />
            </div>

            <div>
              <label className={LABEL_CLS}>ملاحظة أعلى الفاتورة</label>
              <input value={cfg.customHeaderNote || ''} onChange={(e) => setField('customHeaderNote', e.target.value)} className={INPUT_CLS} maxLength={180} />
            </div>

            <div>
              <label className={LABEL_CLS}>نص التذييل المخصص</label>
              <input value={cfg.customFooterText || ''} onChange={(e) => setField('customFooterText', e.target.value)} className={INPUT_CLS} maxLength={220} />
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">العناصر والأعمدة الظاهرة</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {TOGGLE_FIELDS.map((f) => (
                  <label key={f.key} className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-transparent px-3 py-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={Boolean(cfg[f.key])}
                      onChange={(e) => setField(f.key, e.target.checked)}
                      className="size-4 accent-[var(--primary)]"
                    />
                    <span>{f.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Live Preview Stage */}
          <div className="flex items-start justify-center overflow-y-auto bg-muted/60 p-4 lg:col-span-7">
            <div
              className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-white shadow-md"
              style={{ width: isThermal ? '302px' : '100%', maxWidth: isThermal ? '302px' : '640px' }}
            >
              <InvoiceTemplateRenderer
                invoice={previewDoc}
                items={previewDoc.items || []}
                template={{ ...sourceTemplate, category, config: cfg }}
                size={isThermal ? 'thermal_80' : 'a4'}
                marginsPx={isThermal ? { top: 12, right: 12, bottom: 12, left: 12 } : { top: 24, right: 24, bottom: 24, left: 24 }}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-6 py-3.5">
          <button type="button" onClick={onClose} disabled={busy} className={SECONDARY_BTN_CLS}>إلغاء</button>
          <GlowButton type="submit" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <Save className="h-4 w-4" strokeWidth={1.75} />}
            {editMode ? 'حفظ التعديلات' : 'حفظ كقالب مخصص'}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
