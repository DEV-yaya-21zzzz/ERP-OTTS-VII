import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Loader2,
  Palette,
  Printer,
  Save,
  Settings2,
  SlidersHorizontal,
  Store,
} from 'lucide-react';
import { api } from '../lib/api';
import { SETTINGS_DEFAULTS, useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { CARD_CLS } from '../lib/ui';
import GlowButton from '../components/GlowButton';
import GeneralTab from '../components/settings/GeneralTab';
import AppearanceTab from '../components/settings/AppearanceTab';
import StoreTab from '../components/settings/StoreTab';
import PrinterTab from '../components/settings/PrinterTab';
import AdvancedTab from '../components/settings/AdvancedTab';

const TABS = [
  { id: 'general', tKey: 'settings.tabs.general', icon: SlidersHorizontal },
  { id: 'appearance', tKey: 'settings.tabs.appearance', icon: Palette },
  { id: 'store', tKey: 'settings.tabs.store', icon: Store },
  { id: 'printer', tKey: 'settings.tabs.printer', icon: Printer },
  { id: 'advanced', tKey: 'settings.tabs.advanced', icon: Settings2 },
];

export default function Settings() {
  const { settings, persist, reset, refreshFromServer } = useSettings();
  const { updateStoreState } = useAuth();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab');
  const tab = TABS.some((x) => x.id === paramTab) ? paramTab : 'store';
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const setTab = (nextTab) => {
    setSaveError('');
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(settings), [draft, settings]);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(null), 2800);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError('');
    try {
      if (tab === 'store') {
        const res = await api.settings.updateStore({
          store_name: draft.storeName,
          phone: draft.phone,
          address: draft.address,
          wilaya: draft.wilaya,
          commune: draft.commune,
          tax_id: draft.taxId,
          rc: draft.rc,
          nis: draft.nis,
          ai: draft.ai,
          email: draft.email,
          website: draft.website,
          receipt_footer: draft.receiptFooter,
          store_logo: draft.storeLogo,
        });
        updateStoreState(res.store);
        await persist({
          storeName: draft.storeName,
          phone: draft.phone,
          address: draft.address,
          wilaya: draft.wilaya,
          commune: draft.commune,
          taxId: draft.taxId,
          rc: draft.rc,
          nis: draft.nis,
          ai: draft.ai,
          email: draft.email,
          website: draft.website,
          receiptFooter: draft.receiptFooter,
          storeLogo: draft.storeLogo,
        }, { syncServer: false });
      } else {
        await persist(draft);
      }
      showToast(t('settings.actions.saved'));
    } catch (err) {
      setSaveError(err.message || 'تعذر حفظ التغييرات');
    } finally {
      setSaving(false);
    }
  };

  const resetAll = async () => {
    if (window.confirm(t('settings.actions.resetConfirm'))) {
      await reset();
      setDraft(SETTINGS_DEFAULTS);
      showToast(t('settings.actions.resetDone'));
    }
  };

  const activeTab = TABS.find((x) => x.id === tab);
  const showFooterSave = tab === 'general' || tab === 'store';

  return (
    <div className="flex h-full flex-col gap-6 lg:flex-row">
      <aside className="w-full shrink-0 lg:w-64">
        <nav className={`flex gap-1.5 overflow-x-auto p-2 lg:sticky lg:top-0 lg:flex-col ${CARD_CLS}`}>
          {TABS.map(({ id, tKey, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => setTab(id)}
              className={`flex min-h-10 shrink-0 items-center gap-2.5 rounded-[var(--radius-control)] px-3.5 py-2 text-sm font-medium transition-colors ${
                tab === id
                  ? 'border border-primary/20 bg-accent font-semibold text-accent-foreground'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.75} />
              {t(tKey)}
            </button>
          ))}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 space-y-6">
        <div>
          <h2 className="text-xl font-bold text-foreground">{t(activeTab.tKey)}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t(`settings.descriptions.${tab}`)}</p>
        </div>

        {tab === 'general' && <GeneralTab draft={draft} setDraft={setDraft} t={t} />}
        {tab === 'appearance' && (
          <AppearanceTab
            settings={settings}
            persist={(patch) => {
              persist(patch);
              showToast('تم تطبيق المظهر وحفظه');
            }}
            t={t}
          />
        )}
        {tab === 'store' && <StoreTab draft={draft} setDraft={setDraft} t={t} />}
        {tab === 'printer' && <PrinterTab t={t} showToast={showToast} />}
        {tab === 'advanced' && (
          <AdvancedTab
            draft={draft}
            onResetAll={resetAll}
            showToast={showToast}
            refreshSettingsFromServer={refreshFromServer}
            t={t}
          />
        )}

        {saveError && (
          <p className="text-sm font-medium text-destructive">{saveError}</p>
        )}

        {showFooterSave && (
          <div className="flex justify-end border-t border-border pt-5">
            <GlowButton onClick={handleSave} disabled={saving || !dirty}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> {t('settings.actions.saving')}
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" strokeWidth={1.75} /> {t('settings.actions.saveChanges')}
                </>
              )}
            </GlowButton>
          </div>
        )}
      </main>

      {toast && (
        <div className="fixed bottom-6 end-6 z-50 flex items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--success-border)] bg-card px-4 py-3 text-sm font-semibold text-foreground shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-success" strokeWidth={1.75} />
          {toast}
        </div>
      )}
    </div>
  );
}
