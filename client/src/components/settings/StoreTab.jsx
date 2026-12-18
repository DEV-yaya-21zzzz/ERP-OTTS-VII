import { useRef, useState } from 'react';
import {
  Building2,
  FileDigit,
  Globe,
  ImagePlus,
  Mail,
  MapPin,
  Phone,
  Receipt,
  Upload,
  X,
} from 'lucide-react';
import { CARD_CLS, INPUT_CLS, LABEL_CLS, SECONDARY_BTN_CLS } from '../../lib/ui';

function LogoDropzone({ logo, onChange, t }) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => onChange(reader.result);
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-card)] border-2 border-dashed transition-colors ${
          dragOver ? 'border-primary bg-accent' : 'border-border bg-muted/40'
        }`}
      >
        {logo ? (
          <img
            src={logo}
            alt={t('settings.storeProfile.logoAlt')}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center text-muted-foreground">
            <Upload className="mb-1 h-6 w-6" strokeWidth={1.75} />
            <span className="px-2 text-center text-[11px]">
              {t('settings.storeProfile.dropLogoHere')}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <label className={`${SECONDARY_BTN_CLS} cursor-pointer`}>
            <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
            {logo
              ? t('settings.storeProfile.changeLogo')
              : t('settings.storeProfile.uploadLogo')}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          {logo && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-3.5 py-2 text-sm font-medium text-destructive transition-colors hover:opacity-90"
            >
              <X className="h-4 w-4" strokeWidth={1.75} /> {t('settings.storeProfile.remove')}
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t('settings.storeProfile.fileHint')}</p>
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, className = '', ...props }) {
  return (
    <div>
      <label className={LABEL_CLS}>
        <span className="flex items-center gap-1.5">
          {Icon && <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />}
          {label}
        </span>
      </label>
      <input {...props} className={`${INPUT_CLS} ${className}`} />
    </div>
  );
}

export default function StoreTab({ draft, setDraft, t }) {
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });

  return (
    <div className="space-y-6">
      <div className={`${CARD_CLS} space-y-6 p-6`}>
        <div>
          <label className={LABEL_CLS}>
            <span className="flex items-center gap-1.5">
              <ImagePlus className="h-4 w-4 text-primary" strokeWidth={1.75} />{' '}
              {t('settings.storeProfile.storeLogo')}
            </span>
          </label>
          <LogoDropzone
            logo={draft.storeLogo}
            onChange={(v) => setDraft({ ...draft, storeLogo: v })}
            t={t}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            icon={Building2}
            label={t('settings.storeProfile.storeName')}
            value={draft.storeName}
            onChange={set('storeName')}
            placeholder={t('settings.storeProfile.storeNamePlaceholder')}
          />
          <Field
            icon={Phone}
            label={t('settings.storeProfile.phoneNumber')}
            value={draft.phone}
            onChange={set('phone')}
            className="num-tabular"
            placeholder={t('settings.storeProfile.phonePlaceholder')}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            icon={MapPin}
            label={t('settings.storeProfile.wilaya')}
            value={draft.wilaya}
            onChange={set('wilaya')}
            placeholder={t('settings.storeProfile.wilayaPlaceholder')}
          />
          <Field
            icon={MapPin}
            label={t('settings.storeProfile.commune')}
            value={draft.commune}
            onChange={set('commune')}
            placeholder={t('settings.storeProfile.communePlaceholder')}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>
            <span className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />{' '}
              {t('settings.storeProfile.storeAddress')}
            </span>
          </label>
          <textarea
            value={draft.address}
            onChange={set('address')}
            rows={2}
            placeholder={t('settings.storeProfile.addressPlaceholder')}
            className={`${INPUT_CLS} min-h-20 resize-none`}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            icon={Mail}
            type="email"
            dir="ltr"
            label={t('settings.storeProfile.email')}
            value={draft.email}
            onChange={set('email')}
            placeholder={t('settings.storeProfile.emailPlaceholder')}
          />
          <Field
            icon={Globe}
            dir="ltr"
            label={t('settings.storeProfile.website')}
            value={draft.website}
            onChange={set('website')}
            placeholder={t('settings.storeProfile.websitePlaceholder')}
          />
        </div>
      </div>

      {/* Algerian Commercial & Tax Fields */}
      <div className={`${CARD_CLS} space-y-5 p-6`}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <FileDigit className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h3 className="font-semibold text-foreground">المعلومات التجارية والجبائية (الجزائر)</h3>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            icon={FileDigit}
            label={t('settings.storeProfile.rc')}
            value={draft.rc}
            onChange={set('rc')}
            placeholder={t('settings.storeProfile.rcPlaceholder')}
          />
          <Field
            icon={FileDigit}
            label={t('settings.storeProfile.taxId')}
            value={draft.taxId}
            onChange={set('taxId')}
            placeholder={t('settings.storeProfile.taxIdPlaceholder')}
          />
          <Field
            icon={FileDigit}
            label={t('settings.storeProfile.nis')}
            value={draft.nis}
            onChange={set('nis')}
            placeholder={t('settings.storeProfile.nisPlaceholder')}
          />
          <Field
            icon={FileDigit}
            label={t('settings.storeProfile.ai')}
            value={draft.ai}
            onChange={set('ai')}
            placeholder={t('settings.storeProfile.aiPlaceholder')}
          />
          <Field
            icon={Building2}
            label="الشكل القانوني (Forme juridique)"
            value={draft.legalForm || ''}
            onChange={set('legalForm')}
            placeholder="مثال: Ets / EURL / SARL"
          />
          <Field
            icon={FileDigit}
            label="رأس المال الاجتماعي (Capital social)"
            value={draft.capitalSocial || ''}
            onChange={set('capitalSocial')}
            placeholder="مثال: 100,000 دج"
          />
        </div>
      </div>

      {/* Custom Receipt Footer */}
      <div className={`${CARD_CLS} space-y-3 p-6`}>
        <label className={LABEL_CLS}>
          <span className="flex items-center gap-1.5">
            <Receipt className="h-4 w-4 text-primary" strokeWidth={1.75} />{' '}
            {t('settings.storeProfile.receiptFooter')}
          </span>
        </label>
        <textarea
          value={draft.receiptFooter}
          onChange={set('receiptFooter')}
          rows={2}
          placeholder={t('settings.storeProfile.receiptFooterPlaceholder')}
          className={`${INPUT_CLS} min-h-20 resize-none`}
        />
      </div>
    </div>
  );
}
