import { Languages, Percent, Receipt, Volume2, Zap } from 'lucide-react';
import {
  BADGE_PRIMARY_CLS,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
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
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  const setBool = (key) => (v) => setDraft({ ...draft, [key]: v });
  const cleanPrefix = (draft.invoicePrefix || 'INV').trim().replace(/[^A-Za-z0-9_-]/g, '') || 'INV';
  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');

  return (
    <div className="space-y-6">
      <div className={`${CARD_CLS} flex items-center justify-between gap-4 p-6`}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-primary/20 bg-accent text-primary">
            <Languages className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">{t('settings.language.label')}</p>
            <p className="text-xs text-muted-foreground">{t('settings.language.description')}</p>
          </div>
        </div>
        <span className={BADGE_PRIMARY_CLS}>{t('settings.language.arabic')} · RTL</span>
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
            <label className={LABEL_CLS}>{t('settings.general.taxRate')}</label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[120px] flex-1">
                <Percent className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={draft.taxRate}
                  onChange={set('taxRate')}
                  className={`${INPUT_CLS} num-tabular ps-9`}
                />
              </div>
              <div className="flex gap-1.5">
                {[0, 9, 19].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setDraft({ ...draft, taxRate: rate })}
                    className={`min-h-11 rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors ${
                      Number(draft.taxRate) === rate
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
        </div>
      </div>

      {/* POS Behavior */}
      <div className={`${CARD_CLS} space-y-5 p-6`}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Zap className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h3 className="font-semibold text-foreground">تفضيلات وسلوك نقطة البيع (POS)</h3>
        </div>

        <div className="sm:max-w-xs">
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
        </div>
      </div>
    </div>
  );
}
