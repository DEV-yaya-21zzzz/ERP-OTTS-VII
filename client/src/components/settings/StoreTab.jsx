import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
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
    <div className="flex flex-wrap items-center gap-4">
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
          dragOver ? 'border-primary bg-accent' : 'border-border bg-transparent'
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
            <span className="px-2 text-center text-xs">
              {t('settings.storeProfile.dropLogoHere')}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <label className={`${SECONDARY_BTN_CLS} cursor-pointer`}>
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
              className="flex min-h-10 items-center rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-3.5 py-1.5 text-sm font-medium text-destructive transition-colors hover:opacity-90"
            >
              {t('settings.storeProfile.remove')}
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t('settings.storeProfile.fileHint')}</p>
      </div>
    </div>
  );
}

function Field({ label, className = '', ...props }) {
  return (
    <div>
      <label className={LABEL_CLS}>{label}</label>
      <input {...props} className={`${INPUT_CLS} ${className}`} />
    </div>
  );
}

export default function StoreTab({ draft, setDraft, t }) {
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });

  return (
    <div className="space-y-4">
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <div>
          <label className={LABEL_CLS}>{t('settings.storeProfile.storeLogo')}</label>
          <LogoDropzone
            logo={draft.storeLogo}
            onChange={(v) => setDraft({ ...draft, storeLogo: v })}
            t={t}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('settings.storeProfile.storeName')}
            value={draft.storeName}
            onChange={set('storeName')}
            placeholder={t('settings.storeProfile.storeNamePlaceholder')}
          />
          <Field
            label={t('settings.storeProfile.phoneNumber')}
            value={draft.phone}
            onChange={set('phone')}
            className="num-tabular"
            placeholder={t('settings.storeProfile.phonePlaceholder')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('settings.storeProfile.wilaya')}
            value={draft.wilaya}
            onChange={set('wilaya')}
            placeholder={t('settings.storeProfile.wilayaPlaceholder')}
          />
          <Field
            label={t('settings.storeProfile.commune')}
            value={draft.commune}
            onChange={set('commune')}
            placeholder={t('settings.storeProfile.communePlaceholder')}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>{t('settings.storeProfile.storeAddress')}</label>
          <textarea
            value={draft.address}
            onChange={set('address')}
            rows={2}
            placeholder={t('settings.storeProfile.addressPlaceholder')}
            className={`${INPUT_CLS} min-h-18 resize-none`}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            type="email"
            dir="ltr"
            label={t('settings.storeProfile.email')}
            value={draft.email}
            onChange={set('email')}
            placeholder={t('settings.storeProfile.emailPlaceholder')}
          />
          <Field
            dir="ltr"
            label={t('settings.storeProfile.website')}
            value={draft.website}
            onChange={set('website')}
            placeholder={t('settings.storeProfile.websitePlaceholder')}
          />
        </div>
      </div>

      {/* Algerian Commercial & Tax Fields */}
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <h3 className="border-b border-border pb-2.5 font-semibold text-foreground">
          المعلومات التجارية والجبائية (الجزائر)
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('settings.storeProfile.rc')}
            value={draft.rc}
            onChange={set('rc')}
            placeholder={t('settings.storeProfile.rcPlaceholder')}
          />
          <Field
            label={t('settings.storeProfile.taxId')}
            value={draft.taxId}
            onChange={set('taxId')}
            placeholder={t('settings.storeProfile.taxIdPlaceholder')}
          />
          <Field
            label={t('settings.storeProfile.nis')}
            value={draft.nis}
            onChange={set('nis')}
            placeholder={t('settings.storeProfile.nisPlaceholder')}
          />
          <Field
            label={t('settings.storeProfile.ai')}
            value={draft.ai}
            onChange={set('ai')}
            placeholder={t('settings.storeProfile.aiPlaceholder')}
          />
          <Field
            label="الشكل القانوني (Forme juridique)"
            value={draft.legalForm || ''}
            onChange={set('legalForm')}
            placeholder="مثال: Ets / EURL / SARL"
          />
          <Field
            label="رأس المال الاجتماعي (Capital social)"
            value={draft.capitalSocial || ''}
            onChange={set('capitalSocial')}
            placeholder="مثال: 100,000 دج"
          />
        </div>
      </div>

      {/* Custom Receipt Footer */}
      <div className={`${CARD_CLS} space-y-2.5 p-4`}>
        <label className={LABEL_CLS}>{t('settings.storeProfile.receiptFooter')}</label>
        <textarea
          value={draft.receiptFooter}
          onChange={set('receiptFooter')}
          rows={2}
          placeholder={t('settings.storeProfile.receiptFooterPlaceholder')}
          className={`${INPUT_CLS} min-h-18 resize-none`}
        />
      </div>
    </div>
  );
}
