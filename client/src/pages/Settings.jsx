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
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { SETTINGS_DEFAULTS, useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import GlowButton from '../components/GlowButton';
import ConfirmDialog from '../components/ConfirmDialog';
import GeneralTab from '../components/settings/GeneralTab';
import AppearanceTab from '../components/settings/AppearanceTab';
import StoreTab from '../components/settings/StoreTab';
import PrinterTab from '../components/settings/PrinterTab';
import UsersTab from '../components/settings/UsersTab';
import AdvancedTab from '../components/settings/AdvancedTab';

const BASE_TABS = [
  { id: 'general', tKey: 'settings.tabs.general', icon: SlidersHorizontal },
  { id: 'appearance', tKey: 'settings.tabs.appearance', icon: Palette },
  { id: 'store', tKey: 'settings.tabs.store', icon: Store },
  { id: 'printer', tKey: 'settings.tabs.printer', icon: Printer },
  { id: 'users', label: 'المستخدمون', description: 'إدارة حسابات المدراء والكاشير وصلاحيات الوصول.', icon: Users, adminOnly: true },
  { id: 'advanced', tKey: 'settings.tabs.advanced', icon: Settings2 },
];

export default function Settings() {
  const { settings, persist, reset, refreshFromServer } = useSettings();
  const { user, updateStoreState } = useAuth();
  const { t } = useTranslation();
  const TABS = useMemo(
    () => BASE_TABS.filter((x) => !x.adminOnly || user?.role === 'admin'),
    [user?.role]
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab');
  const tab = TABS.some((x) => x.id === paramTab) ? paramTab : 'store';
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [toast, setToast] = useState(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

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
          legal_form: draft.legalForm,
          capital_social: draft.capitalSocial,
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
          legalForm: draft.legalForm,
          capitalSocial: draft.capitalSocial,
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
    setConfirmResetOpen(false);
    await reset();
    setDraft(SETTINGS_DEFAULTS);
    showToast(t('settings.actions.resetDone'));
  };

  const activeTab = TABS.find((x) => x.id === tab);
  const showFooterSave = tab === 'general' || tab === 'store';

  return (
    <div className="space-y-4">
      {/* Apple Frosted Horizontal Sub-Nav */}
      <div className="apple-frosted sticky top-0 z-20 -mx-1 flex items-center gap-1.5 overflow-x-auto rounded-full border border-border p-1.5">
        {TABS.map(({ id, tKey, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              type="button"
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-[var(--radius-control)] px-4 py-2 text-sm transition-all active:scale-[0.95] ${
                active
                  ? 'bg-primary font-semibold text-primary-foreground'
                  : 'font-normal text-muted-foreground hover:bg-muted/70 hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.75} />
              <span>{tKey ? t(tKey) : label}</span>
            </button>
          );
        })}
      </div>

      <div className="min-w-0 space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-foreground">{activeTab.tKey ? t(activeTab.tKey) : activeTab.label}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{activeTab.tKey ? t(`settings.descriptions.${tab}`) : activeTab.description}</p>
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
        {tab === 'users' && user?.role === 'admin' && <UsersTab showToast={showToast} />}
        {tab === 'advanced' && (
          <AdvancedTab
            draft={draft}
            onUpdateSetting={(patch) => {
              persist(patch);
              showToast('تم حفظ تفضيل سطح المكتب');
            }}
            onResetAll={() => setConfirmResetOpen(true)}
            showToast={showToast}
            refreshSettingsFromServer={refreshFromServer}
            t={t}
          />
        )}

        <ConfirmDialog
          open={confirmResetOpen}
          danger
          title="إعادة تعيين إعدادات الواجهة"
          message={t('settings.actions.resetConfirm')}
          confirmLabel="إعادة التعيين"
          onCancel={() => setConfirmResetOpen(false)}
          onConfirm={resetAll}
        />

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
      </div>

      {toast && (
        <div className="fixed bottom-6 end-6 z-50 flex items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--success-border)] bg-card px-4 py-3 text-sm font-semibold text-foreground shadow-md">
          <CheckCircle2 className="h-4 w-4 text-success" strokeWidth={1.75} />
          {toast}
        </div>
      )}
    </div>
  );
}
