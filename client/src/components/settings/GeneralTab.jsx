import { useNavigate } from 'react-router-dom';
import {
  Languages,
  CalendarClock,
  CreditCard,
  FileText,
  Gift,
  Layers,
  LayoutGrid,
  Lock,
  Percent,
  Receipt,
  Scale,
  Stamp,
  Volume2,
  Zap,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, setAppLanguage } from '../../i18n';
import { DOC_TYPE_LABELS } from '../../lib/invoiceTemplateMeta';
import {
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';

function Toggle({ label, description, checked, onChange, icon: Icon }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-muted/40 px-4 py-3.5">
      <div className="flex items-start gap-3">
        {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />}
        <div>
          <p className="text-sm font-medium text-foreground">{label}</p>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          checked ? 'bg-primary' : 'bg-muted'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4.5 w-4.5 rounded-full shadow transition-all ${
            checked ? 'start-[22px] bg-primary-foreground' : 'start-0.5 bg-card'
          }`}
        />
      </button>
    </div>
  );
}

export default function GeneralTab({ draft, setDraft, t }) {
  const navigate = useNavigate();
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  const setBool = (key) => (v) => setDraft({ ...draft, [key]: v });
  const cleanPrefix = (draft.invoicePrefix || 'INV').trim().replace(/[^A-Za-z0-9_-]/g, '') || 'INV';
  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');

  return (
    <div className="space-y-6">
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-4 p-6`}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-primary/20 bg-accent text-primary">
            <Languages className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">{t('settings.language.label')}</p>
            <p className="text-xs text-muted-foreground">{t('settings.language.description')}</p>
          </div>
        </div>
        <div className={SEGMENT_WRAP_CLS}>
          {SUPPORTED_LANGUAGES.map((lng) => (
            <button
              key={lng.code}
              type="button"
              onClick={() => {
                setAppLanguage(lng.code);
                setDraft({ ...draft, language: lng.code });
              }}
              className={segmentBtnCls((draft.language || 'ar') === lng.code)}
            >
              {lng.label}
            </button>
          ))}
        </div>
      </div>

      {/* Invoicing & Tax */}
      <div className={`${CARD_CLS} space-y-5 p-6`}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Receipt className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h3 className="font-semibold text-foreground">الفوترة والضرائب والعملة</h3>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLS}>{t('settings.general.currencyFormat')}</label>
            <select value={draft.currency} onChange={set('currency')} className={INPUT_CLS}>
              <option value="dzd-ar">6,000.00 دج (الافتراضي)</option>
              <option value="dzd-code">6,000.00 DZD</option>
            </select>
          </div>

          <div>
            <label className={LABEL_CLS}>{t('settings.general.invoicePrefix')}</label>
            <input
              value={draft.invoicePrefix}
              maxLength={10}
              onChange={(e) => setDraft({ ...draft, invoicePrefix: e.target.value })}
              placeholder="INV"
              className={`${INPUT_CLS} num-tabular font-mono uppercase`}
            />
            <p className="num-tabular mt-1.5 text-xs text-muted-foreground">
              معاينة الرقم التالي: <span className="font-mono font-semibold text-primary">{`${cleanPrefix}-${todayStr}-0001`}</span>
            </p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLS}>
              <span className="flex items-center gap-1.5">
                <Scale className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                النظام الضريبي في الجزائر
              </span>
            </label>
            <select
              value={draft.taxRegime || 'reel'}
              onChange={(e) => {
                const regime = e.target.value;
                setDraft({
                  ...draft,
                  taxRegime: regime,
                  taxRate: regime === 'ifu' ? 0 : draft.taxRate,
                });
              }}
              className={INPUT_CLS}
            >
              <option value="reel">النظام الحقيقي (يخضع للرسم على القيمة المضافة TVA)</option>
              <option value="ifu">النظام الجزافي الوحيد IFU (معفى من TVA)</option>
            </select>
            {draft.taxRegime === 'ifu' && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                يتم تصفير ضريبة TVA تلقائياً في النظام الجزافي IFU.
              </p>
            )}
          </div>

          <div>
            <label className={LABEL_CLS}>
              <span className="flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                لغة طباعة الفواتير الرسمية وPDF
              </span>
            </label>
            <select
              value={draft.invoiceDocLang || 'ar'}
              onChange={set('invoiceDocLang')}
              className={INPUT_CLS}
            >
              <option value="ar">العربية (الافتراضي)</option>
              <option value="fr">الفرنسية (Facture B2B)</option>
              <option value="bilingual">ثنائي اللغة (العربية + الفرنسية)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <label className={LABEL_CLS}>{t('settings.general.taxRate')}</label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[110px] flex-1">
                <Percent className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  disabled={draft.taxRegime === 'ifu'}
                  value={draft.taxRegime === 'ifu' ? 0 : draft.taxRate}
                  onChange={set('taxRate')}
                  className={`${INPUT_CLS} num-tabular ps-9 disabled:opacity-50`}
                />
              </div>
              <div className="flex gap-1.5">
                {[0, 9, 19].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    disabled={draft.taxRegime === 'ifu'}
                    onClick={() => setDraft({ ...draft, taxRate: rate })}
                    className={`min-h-11 rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors disabled:opacity-45 ${
                      Number(draft.taxRegime === 'ifu' ? 0 : draft.taxRate) === rate
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {rate === 0 ? 'معفى 0%' : `${rate}%`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>{t('settings.general.lowStockThreshold')}</label>
            <input
              type="number"
              min="1"
              max="10000"
              value={draft.lowStockThreshold}
              onChange={set('lowStockThreshold')}
              className={`${INPUT_CLS} num-tabular`}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>
              <span className="flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                مهلة تنبيه الصلاحية (أيام)
              </span>
            </label>
            <input
              type="number"
              min="1"
              max="365"
              value={draft.expiryWarningDays ?? 30}
              onChange={set('expiryWarningDays')}
              className={`${INPUT_CLS} num-tabular`}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>عتبة المنتجات الراكدة (أيام بدون بيع)</label>
            <input
              type="number"
              min="1"
              max="365"
              value={draft.stagnantDays ?? 60}
              onChange={set('stagnantDays')}
              className={`${INPUT_CLS} num-tabular`}
            />
          </div>
        </div>

        <Toggle
          icon={Stamp}
          label="احتساب الطابع الجبائي للدفع نقداً (Timbre Fiscal)"
          description="يطبق آلياً على الفواتير النقدية فقط وفق الشرائح القانونية (>300 دج). يرجى مراجعة الشرائح مع المحاسب المعتمد وفق قانون المالية الساري."
          checked={!!draft.enableTimbreFiscal}
          onChange={setBool('enableTimbreFiscal')}
        />

        <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-primary" strokeWidth={1.75} />
              <p className="text-sm font-semibold text-foreground">القوالب الافتراضية للفواتير (24+)</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/reports?section=templates')}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
            >
              إدارة القوالب
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(DOC_TYPE_LABELS).map(([k, lbl]) => (
              <div key={k} className="rounded-lg border border-border bg-card px-3 py-2 text-xs">
                <p className="text-muted-foreground">{lbl}</p>
                <p className="truncate font-mono text-[11px] font-semibold text-foreground">
                  {draft.defaultInvoiceTemplates?.[k] || '—'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* POS Behavior */}
      <div className={`${CARD_CLS} space-y-5 p-6`}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Zap className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h3 className="font-semibold text-foreground">تفضيلات وسلوك نقطة البيع (POS)</h3>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLS}>{t('settings.general.maxDiscount')}</label>
            <div className="relative">
              <Percent className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={draft.maxDiscountPercent}
                onChange={set('maxDiscountPercent')}
                className={`${INPUT_CLS} num-tabular ps-9`}
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>
              <span className="flex items-center gap-1.5">
                <Gift className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                كسب نقاط الولاء (نقطة لكل X دج مدفوعة)
              </span>
            </label>
            <input
              type="number"
              min="0"
              max="100000"
              step="10"
              value={draft.loyaltyPointsPerDzd ?? 100}
              onChange={set('loyaltyPointsPerDzd')}
              className={`${INPUT_CLS} num-tabular`}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">0 لتعطيل احتساب النقاط</p>
          </div>
        </div>

        <div className="space-y-3">
          <Toggle
            icon={Volume2}
            label={t('settings.general.barcodeSound')}
            description={t('settings.general.barcodeSoundDesc')}
            checked={!!draft.barcodeSound}
            onChange={setBool('barcodeSound')}
          />
          <Toggle
            icon={Zap}
            label={t('settings.general.quickDirectSale')}
            description={t('settings.general.quickDirectSaleDesc')}
            checked={!!draft.quickDirectSale}
            onChange={setBool('quickDirectSale')}
          />
          <Toggle
            icon={Lock}
            label="إلزام فتح وردية صندوق (Shift) قبل البيع"
            description="يمنع تسجيل الفواتير ما لم يتم فتح وردية صندوق وحساب الرصيد الافتتاحي"
            checked={!!draft.requireOpenShift}
            onChange={setBool('requireOpenShift')}
          />
          <Toggle
            icon={CreditCard}
            label="تفعيل البيع الآجل (دفتر الديون / الكارني)"
            description="يسمح بتسجيل المبلغ على حساب الزبون مع تطبيق سقف الدين إن وُجد"
            checked={draft.enableCustomerCredit !== false}
            onChange={setBool('enableCustomerCredit')}
          />
          <Toggle
            icon={Layers}
            label="إظهار شريط الخدمات والوصول السريع في POS"
            description="أزرار سريعة أسفل شريط البحث لإضافة الخدمات غير المخزنة بنقرة واحدة"
            checked={draft.showQuickServicesBar !== false}
            onChange={setBool('showQuickServicesBar')}
          />
          <Toggle
            icon={Layers}
            label="السماح بالبيع عند نفاذ المخزون (مخزون سالب)"
            description="تحذير فقط دون حظر إتمام البيع عند عدم تطابق الجرد الفعلي مؤقتاً"
            checked={!!draft.allowNegativeStock}
            onChange={setBool('allowNegativeStock')}
          />
        </div>
      </div>
    </div>
  );
}
