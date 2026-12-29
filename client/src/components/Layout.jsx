import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Bell,
  Database,
  Download,
  Moon,
  PanelLeft,
  Search,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AnimatedSidebarInset,
  AnimatedSidebarProvider,
  AnimatedSidebarTrigger,
} from '@/components/ui/animated-sidebar';
import { api } from '../lib/api';
import { number } from '../lib/format';
import { useSettings } from '../context/SettingsContext';
import Sidebar from './Sidebar';
import { SolidPanelToggle } from './sidebar/SolidSidebarIcons';
import CommandPaletteModal from './CommandPaletteModal';
import InvoicesFolderOnboardingModal from './InvoicesFolderOnboardingModal';

const STORAGE_KEY = 'erp-otts:sidebar-mode';
const LEGACY_STORAGE_KEY = 'erp-otts:sidebar-collapsed';
const SIDEBAR_MODES = ['expanded', 'mini', 'hidden'];

const PAGE_TITLE_KEYS = {
  '/': 'layout.pageTitle.dashboard',
  '/products': 'layout.pageTitle.products',
  '/pos': 'layout.pageTitle.quickPos',
  '/customers': 'layout.pageTitle.customers',
  '/suppliers': 'layout.pageTitle.suppliers',
  '/reports': 'layout.pageTitle.invoicesReports',
  '/settings': 'layout.pageTitle.settings',
};

function readInitialMode(settings) {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (SIDEBAR_MODES.includes(val)) return val;
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy === '1') return 'hidden';
    if (legacy === '0') return 'expanded';
  } catch {
    /* ignore */
  }
  if (SIDEBAR_MODES.includes(settings?.sidebarDefaultMode)) {
    return settings.sidebarDefaultMode;
  }
  return settings?.sidebarCollapsedDefault ? 'hidden' : 'mini';
}

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, persist } = useSettings();
  const { t } = useTranslation();
  const [sidebarMode, setSidebarMode] = useState(() => readInitialMode(settings));
  const [serverOnline, setServerOnline] = useState(true);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState({ lowStock: [], expiring: [], overCredit: [] });
  const [updaterState, setUpdaterState] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const bellRef = useRef(null);

  useEffect(() => {
    let active = true;
    const pingHealth = async () => {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (active) setServerOnline(res.ok);
      } catch {
        if (active) setServerOnline(false);
      }
    };
    pingHealth();
    const timer = setInterval(pingHealth, 30000);
    window.addEventListener('online', pingHealth);
    window.addEventListener('offline', () => active && setServerOnline(false));
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', pingHealth);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    const loadAlerts = async () => {
      try {
        const [products, customers] = await Promise.all([
          api.products.list({ includeFrozen: '0' }).catch(() => []),
          api.customers.list().catch(() => []),
        ]);
        if (!active) return;

        const thresholdFallback = Number(settings.lowStockThreshold) || 5;
        const warnDays = Number(settings.expiryWarningDays) || 30;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const lowStock = (products || []).filter(
          (p) =>
            !p.is_service &&
            !p.is_frozen &&
            Number(p.stock_quantity) <= (Number(p.min_stock) > 0 ? Number(p.min_stock) : thresholdFallback)
        );

        const expiring = (products || []).filter((p) => {
          if (!p.expiry_date || p.is_frozen) return false;
          const exp = new Date(`${p.expiry_date}T00:00:00`);
          const days = Math.ceil((exp - today) / 86400000);
          return days <= warnDays;
        });

        const overCredit = (customers || []).filter(
          (c) => Number(c.credit_limit) > 0 && Number(c.balance_due) >= Number(c.credit_limit)
        );

        setAlerts({ lowStock, expiring, overCredit });
      } catch {
        /* ignore alert polling error */
      }
    };

    loadAlerts();
    const tmr = setInterval(loadAlerts, 60000);
    return () => {
      active = false;
      clearInterval(tmr);
    };
  }, [settings.lowStockThreshold, settings.expiryWarningDays, location.pathname]);

  useEffect(() => {
    if (!alertsOpen) return;
    const handleClickOutside = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [alertsOpen]);

  useEffect(() => {
    const bridge = window.electronApp;
    if (!bridge?.getUpdaterState) return undefined;
    let active = true;
    bridge.getUpdaterState().then((s) => {
      if (active && s) setUpdaterState(s);
    }).catch(() => {});
    const unsubscribe = bridge.onUpdaterState?.((s) => {
      if (!active || !s) return;
      setUpdaterState(s);
      if (s.status === 'downloaded') setUpdateDismissed(false);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const totalAlerts = alerts.lowStock.length + alerts.expiring.length + alerts.overCredit.length;

  const title = location.pathname.startsWith('/customers/')
    ? 'ملف الزبون والدفتر'
    : location.pathname.startsWith('/suppliers/')
      ? 'ملف المورد والدفتر'
      : t(PAGE_TITLE_KEYS[location.pathname] || 'app.name');
  const isDark = settings.theme === 'dark';

  const handleModeChange = (nextMode) => {
    const safeMode = SIDEBAR_MODES.includes(nextMode) ? nextMode : 'mini';
    setSidebarMode(safeMode);
    try {
      localStorage.setItem(STORAGE_KEY, safeMode);
      localStorage.setItem(LEGACY_STORAGE_KEY, safeMode === 'hidden' ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  };

  useEffect(() => {
    const onModeEvent = (e) => {
      if (SIDEBAR_MODES.includes(e.detail)) setSidebarMode(e.detail);
    };
    window.addEventListener('erp-otts:sidebar-mode-change', onModeEvent);
    return () => window.removeEventListener('erp-otts:sidebar-mode-change', onModeEvent);
  }, []);

  const cycleSidebarMode = () => {
    const idx = SIDEBAR_MODES.indexOf(sidebarMode);
    const next = SIDEBAR_MODES[(idx + 1) % SIDEBAR_MODES.length];
    handleModeChange(next);
  };

  const useSolidToggle = (settings.sidebarIconStyle || 'fill') === 'fill';

  const dateLocale =
    settings.language === 'fr' ? 'fr-DZ' : settings.language === 'en' ? 'en-GB' : 'ar-DZ-u-nu-latn';
  const todayFormatted = new Intl.DateTimeFormat(dateLocale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  return (
    <AnimatedSidebarProvider
      open={sidebarMode === 'expanded'}
      onOpenChange={(nextOpen) => handleModeChange(nextOpen ? 'expanded' : 'hidden')}
      onToggleSidebar={cycleSidebarMode}
      className="h-dvh min-h-0 overflow-hidden bg-background text-foreground"
    >
      <Sidebar mode={sidebarMode} onExpand={() => handleModeChange('expanded')} />

      <AnimatedSidebarInset className="min-h-0 bg-background">
        <header className="apple-frosted sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <AnimatedSidebarTrigger
              title={t('sidebar.cycleModeHint')}
              className="size-10 rounded-full border border-transparent text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {useSolidToggle ? (
                <SolidPanelToggle className="size-5" />
              ) : (
                <PanelLeft aria-hidden="true" className="size-5" strokeWidth={1.75} />
              )}
            </AnimatedSidebarTrigger>
            <div className="h-5 w-px shrink-0 bg-border" />
            <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">
              {title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Global Ctrl+K Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              title="بحث سريع في النظام (Ctrl+K)"
              className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-card px-3 text-xs font-normal text-muted-foreground transition-colors hover:text-foreground active:scale-[0.97]"
            >
              <Search className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
              <span className="hidden md:inline">{t('layout.quickSearch')}</span>
              <kbd className="hidden rounded-[var(--radius-control)] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs sm:inline">
                Ctrl+K
              </kbd>
            </button>

            {/* Notifications Bell */}
            <div ref={bellRef} className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((v) => !v)}
                aria-label="التنبيهات"
                className="relative inline-flex size-9 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-foreground transition-colors hover:bg-muted active:scale-[0.97]"
              >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {totalAlerts > 0 && (
                  <span className="num-tabular absolute -top-1.5 -end-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold leading-none text-destructive-foreground">
                    {totalAlerts > 99 ? '99+' : totalAlerts}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute end-0 top-11 z-50 w-80 overflow-hidden rounded-[var(--radius-card)] border border-border bg-popover text-popover-foreground shadow-md">
                  <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                    <span className="text-sm font-semibold text-foreground">التنبيهات</span>
                    <span className="num-tabular text-xs text-muted-foreground">
                      {number(totalAlerts)} تنبيه
                    </span>
                  </div>
                  <div className="max-h-72 divide-y divide-border overflow-y-auto text-xs">
                    {totalAlerts === 0 ? (
                      <p className="px-4 py-6 text-center text-muted-foreground">
                        كل المؤشرات سليمة ولا توجد تنبيهات حالياً.
                      </p>
                    ) : (
                      <>
                        {alerts.lowStock.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAlertsOpen(false);
                              navigate('/products?filter=low');
                            }}
                            className="flex w-full items-start gap-2.5 px-4 py-3 text-start hover:bg-muted/50"
                          >
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" strokeWidth={1.75} />
                            <div>
                              <p className="font-semibold text-foreground">
                                {number(alerts.lowStock.length)} منتج في حد الانخفاض أو النفاد
                              </p>
                              <p className="mt-0.5 text-muted-foreground">اضغط لعرض قائمة المخزون المنخفض</p>
                            </div>
                          </button>
                        )}
                        {alerts.expiring.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAlertsOpen(false);
                              navigate('/products');
                            }}
                            className="flex w-full items-start gap-2.5 px-4 py-3 text-start hover:bg-muted/50"
                          >
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" strokeWidth={1.75} />
                            <div>
                              <p className="font-semibold text-foreground">
                                {number(alerts.expiring.length)} منتج قريب من انتهاء الصلاحية
                              </p>
                              <p className="mt-0.5 text-muted-foreground">تأكد من التواريخ في قائمة المنتجات</p>
                            </div>
                          </button>
                        )}
                        {alerts.overCredit.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAlertsOpen(false);
                              navigate('/customers');
                            }}
                            className="flex w-full items-start gap-2.5 px-4 py-3 text-start hover:bg-muted/50"
                          >
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
                            <div>
                              <p className="font-semibold text-foreground">
                                {number(alerts.overCredit.length)} زبون بلغ سقف الدين المسموح
                              </p>
                              <p className="mt-0.5 text-muted-foreground">اضغط لمراجعة حسابات الكارني</p>
                            </div>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {settings.showStatusIndicator && (
              <span
                title={
                  serverOnline
                    ? 'قاعدة البيانات المحلية SQLite وخادم Express يعملان بشكل طبيعي'
                    : 'تعذر الوصول للخادم المحلي — تحقق من حالة التشغيل'
                }
                className={`hidden items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-semibold lg:inline-flex ${
                  serverOnline
                    ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-success'
                    : 'border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive'
                }`}
              >
                {serverOnline ? (
                  <Database className="h-3.5 w-3.5" strokeWidth={1.75} />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                <span>{serverOnline ? t('layout.connectedSqlite') : t('layout.disconnected')}</span>
              </span>
            )}

            <span className="hidden rounded-[var(--radius-control)] border border-border bg-card px-2.5 py-1.5 text-xs font-normal text-muted-foreground xl:inline-block">
              {todayFormatted}
            </span>

            <button
              type="button"
              onClick={() => {
                const order = ['ar', 'fr', 'en'];
                const next = order[(order.indexOf(settings.language || 'ar') + 1) % order.length];
                persist({ language: next });
              }}
              title={t('layout.toggleLanguage')}
              className="inline-flex h-9 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card px-2.5 font-mono text-xs font-semibold uppercase text-foreground transition-colors hover:bg-muted active:scale-[0.97]"
            >
              {settings.language || 'ar'}
            </button>

            <button
              type="button"
              onClick={() => persist({ theme: isDark ? 'light' : 'dark' })}
              title={t('layout.toggleTheme')}
              aria-label={t('layout.toggleTheme')}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-card px-3 text-xs font-normal text-foreground transition-colors hover:bg-muted active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isDark ? (
                <>
                  <Sun className="size-4 text-amber-400" strokeWidth={1.75} />
                  <span className="hidden sm:inline">{t('layout.lightLabel')}</span>
                </>
              ) : (
                <>
                  <Moon className="size-4 text-primary" strokeWidth={1.75} />
                  <span className="hidden sm:inline">{t('layout.darkLabel')}</span>
                </>
              )}
            </button>
          </div>
        </header>

        {updaterState?.status === 'downloaded' && !updateDismissed && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--success-border)] bg-[var(--success-soft)] px-4 py-2 text-xs text-foreground">
            <div className="flex items-center gap-2 font-medium text-success">
              <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                تحديث جديد جاهز (v{updaterState.availableVersion}) — سيُثبَّت تلقائياً عند الإغلاق أو اضغط للتثبيت الآن.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.electronApp?.installUpdate?.()}
                className="rounded-[var(--radius-control)] bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                إعادة التشغيل للتثبيت
              </button>
              <button
                type="button"
                onClick={() => setUpdateDismissed(true)}
                aria-label="إخفاء مؤقتاً"
                className="rounded-[var(--radius-control)] p-1 text-muted-foreground hover:bg-card hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main
          className={
            location.pathname === '/pos'
              ? 'min-h-0 flex-1 overflow-y-auto bg-background p-2.5 pb-24 sm:p-3 sm:pb-24 md:pb-3 lg:overflow-hidden'
              : 'min-h-0 flex-1 overflow-y-auto bg-background p-3 pb-24 sm:p-4 sm:pb-24 md:pb-4 lg:p-4'
          }
        >
          <div
            className={
              location.pathname === '/pos'
                ? 'h-full w-full'
                : 'mx-auto w-full max-w-[1440px]'
            }
          >
            <Outlet />
          </div>
        </main>
      </AnimatedSidebarInset>

      <CommandPaletteModal open={cmdOpen} onClose={() => setCmdOpen(false)} />
      <InvoicesFolderOnboardingModal />
    </AnimatedSidebarProvider>
  );
}
