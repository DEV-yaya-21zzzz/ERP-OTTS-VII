import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

const STORAGE_KEY = 'erp-otts:settings';
const TOKEN_KEY = 'erp-otts:auth-token';
const THEME_VERSION_KEY = 'erp-otts:theme-v2';

export const PALETTE_OPTIONS = [
  {
    id: 'royal',
    name: 'الملكي الكلاسيكي',
    subtitle: 'رمادي دافئ مع أزرق ملكي وأخضر زمردي',
    light: { bg: '#f7f6f2', card: '#ffffff', primary: '#1d4ed8', secondary: '#059669' },
    dark: { bg: '#0f141d', card: '#161d29', primary: '#3b82f6', secondary: '#10b981' },
  },
  {
    id: 'emerald',
    name: 'الزمردي التجاري',
    subtitle: 'أخضر غابات عميق مع لمسة ذهبية دافئة',
    light: { bg: '#f3f7f4', card: '#ffffff', primary: '#047857', secondary: '#d97706' },
    dark: { bg: '#0b1512', card: '#12211c', primary: '#10b981', secondary: '#f59e0b' },
  },
  {
    id: 'petrol',
    name: 'البترولي الحديث',
    subtitle: 'تيل بترولي احترافي مع تباين بنفسجي متوازن',
    light: { bg: '#f2f6f8', card: '#ffffff', primary: '#0f766e', secondary: '#6d28d9' },
    dark: { bg: '#0b1318', card: '#121e26', primary: '#14b8a6', secondary: '#a78bfa' },
  },
];

export const SETTINGS_DEFAULTS = {
  theme: 'light',
  palette: 'royal',
  radius: 'medium',
  fontScale: 'md',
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
  email: '',
  website: '',
  receiptFooter: '',
  currency: 'dzd-ar',
  lowStockThreshold: 5,
  invoicePrefix: 'INV',
  taxRate: 0,
  barcodeSound: true,
  maxDiscountPercent: 100,
  quickDirectSale: false,
  sidebarCollapsedDefault: false,
  showStatusIndicator: true,
  lowStockAlerts: true,
  compactCards: false,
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
        theme: 'light',
        palette: 'royal',
        currency: 'dzd-ar',
      };
    }
    return { ...SETTINGS_DEFAULTS, ...parsed };
  } catch {
    return SETTINGS_DEFAULTS;
  }
}

function applySettings(s) {
  const theme = s.theme === 'dark' ? 'dark' : 'light';
  const palette = PALETTE_OPTIONS.some((p) => p.id === s.palette) ? s.palette : 'royal';
  const radius = ['sharp', 'medium', 'pill'].includes(s.radius) ? s.radius : 'medium';
  const fontScale = ['sm', 'md', 'lg'].includes(s.fontScale) ? s.fontScale : 'md';

  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.palette = palette;
  root.dataset.radius = radius;
  root.dataset.fontScale = fontScale;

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
        /* storage unavailable — keep in-memory */
      }
      return next;
    });

    const token = localStorage.getItem(TOKEN_KEY);
    if (syncServer && token && nextSnapshot) {
      try {
        await api.settings.update({
          theme: nextSnapshot.theme,
          palette: nextSnapshot.palette,
          radius: nextSnapshot.radius,
          fontScale: nextSnapshot.fontScale,
          currency: nextSnapshot.currency,
          lowStockThreshold: nextSnapshot.lowStockThreshold,
          invoicePrefix: nextSnapshot.invoicePrefix,
          taxRate: nextSnapshot.taxRate,
          barcodeSound: nextSnapshot.barcodeSound,
          maxDiscountPercent: nextSnapshot.maxDiscountPercent,
          quickDirectSale: nextSnapshot.quickDirectSale,
          sidebarCollapsedDefault: nextSnapshot.sidebarCollapsedDefault,
          showStatusIndicator: nextSnapshot.showStatusIndicator,
          lowStockAlerts: nextSnapshot.lowStockAlerts,
          compactCards: nextSnapshot.compactCards,
        });
      } catch {
        /* localStorage already persisted even if user is non-admin cashier */
      }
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
