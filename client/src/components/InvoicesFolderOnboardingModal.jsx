import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, FolderOpen } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import {
  ALERT_WARNING_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import {
  middleEllipsis,
  pickInvoicesDirectory,
  resolveDefaultInvoicesPath,
} from '../lib/invoicesFolder';
import GlowButton from './GlowButton';

export default function InvoicesFolderOnboardingModal() {
  const { settings, syncedFromServer, persist } = useSettings();
  const { t } = useTranslation();
  const [defaultPath, setDefaultPath] = useState('');
  const [pendingOutsidePath, setPendingOutsidePath] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [saving, setSaving] = useState(false);

  const visible = Boolean(syncedFromServer && !settings.invoicesFolderConfigured);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    resolveDefaultInvoicesPath().then((p) => {
      if (active) setDefaultPath(p);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  if (!visible) return null;

  const commitFolder = async (folderPath) => {
    setSaving(true);
    try {
      await persist({
        invoicesFolder: folderPath || '',
        invoicesFolderConfigured: true,
      });
      setPendingOutsidePath('');
    } finally {
      setSaving(false);
    }
  };

  const handleChooseFolder = async () => {
    const res = await pickInvoicesDirectory(settings.invoicesFolder || defaultPath);
    if (res?.unsupportedNativePicker) {
      setShowManual(true);
      setManualInput(settings.invoicesFolder || defaultPath);
      return;
    }
    if (!res || res.canceled || !res.path) return;
    if (res.outsideProfile) {
      setPendingOutsidePath(res.path);
      return;
    }
    await commitFolder(res.path);
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('settings.printer.dialog.setupTitle')}
        className={`w-full max-w-md space-y-4 p-6 ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-primary">
            <FolderOpen className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-foreground">
              {t('settings.printer.dialog.setupTitle')}
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t('settings.printer.dialog.setupDesc')}
            </p>
          </div>
        </div>

        <div
          title={defaultPath}
          className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 font-mono text-xs text-foreground"
          dir="ltr"
        >
          {middleEllipsis(defaultPath || 'Documents\\ERP-OTTS\\Invoices', 44)}
        </div>

        {pendingOutsidePath && (
          <div className={`flex-col items-stretch gap-2.5 ${ALERT_WARNING_CLS}`}>
            <div className="flex items-start gap-2 text-xs">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <div>
                <p>{t('settings.printer.outsideProfileConfirm')}</p>
                <p className="mt-1 break-all font-mono text-[11px] opacity-85" dir="ltr">
                  {pendingOutsidePath}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingOutsidePath('')}
                className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
              >
                {t('settings.printer.cancelAction')}
              </button>
              <GlowButton
                disabled={saving}
                onClick={() => commitFolder(pendingOutsidePath)}
                className="min-h-8 px-3 py-1 text-xs"
              >
                {t('settings.printer.confirmContinue')}
              </GlowButton>
            </div>
          </div>
        )}

        {showManual && (
          <div className="flex gap-2">
            <input
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              dir="ltr"
              placeholder={defaultPath}
              className="h-10 flex-1 rounded-xl border border-input bg-card px-3 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <GlowButton
              disabled={saving || !manualInput.trim()}
              onClick={() => commitFolder(manualInput.trim())}
              className="px-3 text-xs"
            >
              {t('settings.printer.confirmContinue')}
            </GlowButton>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={() => commitFolder(defaultPath || '')}
            className={SECONDARY_BTN_CLS}
          >
            {t('settings.printer.useDefaultFolder')}
          </button>
          <GlowButton disabled={saving} onClick={handleChooseFolder}>
            <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
            {t('settings.printer.chooseFolder')}
          </GlowButton>
        </div>
      </div>
    </div>
  );
}
