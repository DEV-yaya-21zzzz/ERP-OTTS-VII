import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { setAppLanguage } from '../i18n';

const STORAGE_KEY = 'erp-otts:settings';
const TOKEN_KEY = 'erp-otts:auth-token';
const THEME_VERSION_KEY = 'erp-otts:theme-v4';

export const PALETTE_OPTIONS = [
  {
    id: 'otts',
    name: 'OTTS Groupe (الافتراضي)',
    subtitle: 'هوية أم الطوب — غابة عميقة، ضباب ورمل دافئ',
    light: { bg: '#F7F5EF', card: '#FFFFFF', primary: '#1F5A3A', primaryFg: '#FFFFFF', secondary: '#0F2A1D' },
    dark: { bg: '#09130E', card: '#12241C', primary: '#2D7C52', primaryFg: '#FFFFFF', secondary: '#B6E04A' },
  },
  {
    id: 'apple',
    name: 'Apple Gallery',
    subtitle: 'معرض أبيض هادئ وأزرق تفاعلي مع وضع ليلي أسود',
    light: { bg: '#f5f5f7', card: '#ffffff', primary: '#0066cc', primaryFg: '#ffffff', secondary: '#1d1d1f' },
    dark: { bg: '#000000', card: '#272729', primary: '#2997ff', primaryFg: '#ffffff', secondary: '#cccccc' },
  },
  {
    id: 'royal',
    name: 'الملكي الكلاسيكي',
    subtitle: 'رمادي دافئ مع أزرق ملكي وأخضر زمردي',
    light: { bg: '#f7f6f2', card: '#ffffff', primary: '#1d4ed8', primaryFg: '#ffffff', secondary: '#059669' },
    dark: { bg: '#0f141d', card: '#161d29', primary: '#3b82f6', primaryFg: '#ffffff', secondary: '#10b981' },
  },
  {
    id: 'emerald',
    name: 'الزمردي التجاري',
    subtitle: 'أخضر غابات عميق مع لمسة ذهبية دافئة',
    light: { bg: '#f3f7f4', card: '#ffffff', primary: '#047857', primaryFg: '#ffffff', secondary: '#d97706' },
    dark: { bg: '#0b1512', card: '#12211c', primary: '#10b981', primaryFg: '#032217', secondary: '#f59e0b' },
  },
  {
    id: 'petrol',
    name: 'البترولي الحديث',
    subtitle: 'تيل بترولي احترافي مع تباين بنفسجي متوازن',
    light: { bg: '#f2f6f8', card: '#ffffff', primary: '#0f766e', primaryFg: '#ffffff', secondary: '#6d28d9' },
    dark: { bg: '#0b1318', card: '#121e26', primary: '#14b8a6', primaryFg: '#04201d', secondary: '#a78bfa' },
  },
];

export const SETTINGS_DEFAULTS = {
  theme: 'light',
  palette: 'otts',
  radius: 'medium',
  fontScale: 'md',
  language: 'ar',
  storeName: 'ERP-OTTS',
  storeLogo: '',
  address: '',
  wilaya: '',
  commune: '',
  phone: '',
  taxId: '',
  rc: '',
  nis: '',
  ai: '',
  legalForm: '',
  capitalSocial: '',
  email: '',
  website: '',
  receiptFooter: '',
  currency: 'dzd-ar',
  lowStockThreshold: 5,
  expiryWarningDays: 30,
  stagnantDays: 60,
  invoicePrefix: 'INV',
  taxRegime: 'reel',
  taxRate: 0,
  enableTimbreFiscal: false,
  invoiceDocLang: 'ar',
  defaultInvoiceTemplates: {},
  barcodeSound: true,
  maxDiscountPercent: 100,
  quickDirectSale: false,
  allowNegativeStock: false,
  requireOpenShift: false,
  showQuickServicesBar: true,
  enableCustomerCredit: true,
  loyaltyPointsPerDzd: 100,
  sidebarCollapsedDefault: false,
  sidebarDefaultMode: 'mini',
  sidebarMiniStyle: 'grid-dock',
  sidebarBlurLevel: 'medium',
  sidebarIconStyle: 'fill',
  showStatusIndicator: true,
  lowStockAlerts: true,
  compactCards: false,
  closeToTray: true,
  enableCustomerDisplay: true,
  autoBackupCount: 7,
  invoicesFolder: '',
  invoicesFolderConfigured: false,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const migrated = localStorage.getItem(THEME_VERSION_KEY);
    if (!migrated) {
      localStorage.setItem(THEME_VERSION_KEY, '1');
      return {
        ...SETTINGS_DEFAULTS,
        ...parsed,
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        palette: 'otts',
        radius: 'medium',
        currency: parsed.currency || 'dzd-ar',
      };
    }
    return { ...SETTINGS_DEFAULTS, ...parsed };
  } catch {
    return SETTINGS_DEFAULTS;
  }
}

function applySettings(s) {
  const theme = s.theme === 'dark' ? 'dark' : 'light';
  const palette = ['otts', 'apple', 'royal', 'emerald', 'petrol'].includes(s.palette) ? s.palette : 'otts';
  const radius = ['sharp', 'medium', 'pill'].includes(s.radius) ? s.radius : 'medium';
  const fontScale = ['sm', 'md', 'lg'].includes(s.fontScale) ? s.fontScale : 'md';
  const sidebarBlur = ['none', 'light', 'medium'].includes(s.sidebarBlurLevel) ? s.sidebarBlurLevel : 'medium';

  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.palette = palette;
  root.dataset.radius = radius;
  root.dataset.fontScale = fontScale;
  root.dataset.sidebarBlur = sidebarBlur;
  setAppLanguage(s.language || 'ar');

  const activePalette = PALETTE_OPTIONS.find((p) => p.id === palette) || PALETTE_OPTIONS[0];
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? activePalette.dark.bg : activePalette.light.bg);
  }
}

function mapStoreToLocal(store) {
  if (!store) return {};
  return {
    storeName: store.store_name || SETTINGS_DEFAULTS.storeName,
    storeLogo: store.store_logo || '',
    address: store.address || '',
    wilaya: store.wilaya || '',
    commune: store.commune || '',
    phone: store.phone || '',
    taxId: store.tax_id || '',
    rc: store.rc || '',
    nis: store.nis || '',
    ai: store.ai || '',
    legalForm: store.legal_form || '',
    capitalSocial: store.capital_social || '',
    email: store.email || '',
    website: store.website || '',
    receiptFooter: store.receipt_footer || '',
  };
}

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings);
  const [syncedFromServer, setSyncedFromServer] = useState(false);

  useEffect(() => {
    applySettings(settings);
  }, [settings]);

  const refreshFromServer = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    try {
      const res = await api.settings.get();
      setSettings((prev) => {
        const merged = {
          ...prev,
          ...res.settings,
          ...mapStoreToLocal(res.store),
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch {
          /* ignore */
        }
        return merged;
      });
      setSyncedFromServer(true);
      return res;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    refreshFromServer();
    const onAuthReady = () => refreshFromServer();
    window.addEventListener('erp:auth-ready', onAuthReady);
    return () => window.removeEventListener('erp:auth-ready', onAuthReady);
  }, [refreshFromServer]);

  const persist = async (patch, { syncServer = true } = {}) => {
    let nextSnapshot;
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      nextSnapshot = next;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });

    const token = localStorage.getItem(TOKEN_KEY);
    if (syncServer && token && nextSnapshot) {
      await api.settings.update({
        theme: nextSnapshot.theme,
        palette: nextSnapshot.palette,
        radius: nextSnapshot.radius,
        fontScale: nextSnapshot.fontScale,
        language: nextSnapshot.language,
        currency: nextSnapshot.currency,
        lowStockThreshold: nextSnapshot.lowStockThreshold,
        expiryWarningDays: nextSnapshot.expiryWarningDays,
        stagnantDays: nextSnapshot.stagnantDays,
        invoicePrefix: nextSnapshot.invoicePrefix,
        taxRegime: nextSnapshot.taxRegime,
        taxRate: nextSnapshot.taxRate,
        enableTimbreFiscal: nextSnapshot.enableTimbreFiscal,
        invoiceDocLang: nextSnapshot.invoiceDocLang,
        barcodeSound: nextSnapshot.barcodeSound,
        maxDiscountPercent: nextSnapshot.maxDiscountPercent,
        quickDirectSale: nextSnapshot.quickDirectSale,
        allowNegativeStock: nextSnapshot.allowNegativeStock,
        requireOpenShift: nextSnapshot.requireOpenShift,
        showQuickServicesBar: nextSnapshot.showQuickServicesBar,
        enableCustomerCredit: nextSnapshot.enableCustomerCredit,
        loyaltyPointsPerDzd: nextSnapshot.loyaltyPointsPerDzd,
        sidebarCollapsedDefault: nextSnapshot.sidebarCollapsedDefault,
        sidebarDefaultMode: nextSnapshot.sidebarDefaultMode,
        sidebarMiniStyle: nextSnapshot.sidebarMiniStyle,
        sidebarBlurLevel: nextSnapshot.sidebarBlurLevel,
        sidebarIconStyle: nextSnapshot.sidebarIconStyle,
        showStatusIndicator: nextSnapshot.showStatusIndicator,
        lowStockAlerts: nextSnapshot.lowStockAlerts,
        compactCards: nextSnapshot.compactCards,
        closeToTray: nextSnapshot.closeToTray,
        enableCustomerDisplay: nextSnapshot.enableCustomerDisplay,
        autoBackupCount: nextSnapshot.autoBackupCount,
        invoicesFolder: nextSnapshot.invoicesFolder || '',
        invoicesFolderConfigured: Boolean(nextSnapshot.invoicesFolderConfigured),
      });
    }
  };

  const reset = async () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    const base = { ...SETTINGS_DEFAULTS };
    setSettings(base);
    if (localStorage.getItem(TOKEN_KEY)) {
      await api.settings.update(base).catch(() => {});
    }
  };

  return (
    <SettingsContext.Provider
      value={{
        settings,
        persist,
        reset,
        refreshFromServer,
        syncedFromServer,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within a SettingsProvider');
  return ctx;
}
