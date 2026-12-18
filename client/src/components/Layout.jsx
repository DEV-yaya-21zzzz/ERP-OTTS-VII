import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Database, Moon, PanelLeft, Sun, WifiOff } from 'lucide-react';
import {
  AnimatedSidebarInset,
  AnimatedSidebarProvider,
  AnimatedSidebarTrigger,
} from '@/components/ui/animated-sidebar';
import { useSettings } from '../context/SettingsContext';
import Sidebar from './Sidebar';

const STORAGE_KEY = 'erp-otts:sidebar-collapsed';

const PAGE_TITLE_KEYS = {
  '/': 'layout.pageTitle.dashboard',
  '/products': 'layout.pageTitle.products',
  '/pos': 'layout.pageTitle.quickPos',
  '/reports': 'layout.pageTitle.invoicesReports',
  '/settings': 'layout.pageTitle.settings',
};

function readInitialOpen(collapsedDefault) {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === '1') return false;
    if (val === '0') return true;
  } catch {
    /* ignore */
  }
  return !collapsedDefault;
}

export default function Layout() {
  const location = useLocation();
  const { settings, persist } = useSettings();
  const { t } = useTranslation();
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    readInitialOpen(settings.sidebarCollapsedDefault)
  );
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const onOn = () => setOnline(true);
    const onOff = () => setOnline(false);
    window.addEventListener('online', onOn);
    window.addEventListener('offline', onOff);
    return () => {
      window.removeEventListener('online', onOn);
      window.removeEventListener('offline', onOff);
    };
  }, []);

  const title = t(PAGE_TITLE_KEYS[location.pathname] || 'app.name');
  const isDark = settings.theme === 'dark';

  const handleOpenChange = (nextOpen) => {
    setSidebarOpen(nextOpen);
    try {
      localStorage.setItem(STORAGE_KEY, nextOpen ? '0' : '1');
    } catch {
      /* storage unavailable */
    }
  };

  const todayFormatted = new Intl.DateTimeFormat('ar-DZ-u-nu-latn', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  return (
    <AnimatedSidebarProvider
      open={sidebarOpen}
      onOpenChange={handleOpenChange}
      className="h-dvh min-h-0 overflow-hidden bg-background text-foreground"
    >
      <Sidebar />

      <AnimatedSidebarInset className="min-h-0 bg-background">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/85 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <AnimatedSidebarTrigger className="size-10 rounded-[var(--radius-control)] border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground">
              <PanelLeft aria-hidden="true" className="size-5" strokeWidth={1.75} />
            </AnimatedSidebarTrigger>
            <div className="h-5 w-px shrink-0 bg-border" />
            <h1 className="truncate text-base font-bold text-foreground sm:text-lg">
              {title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {settings.showStatusIndicator && (
              <span
                title={online ? 'قاعدة البيانات المحلية SQLite متصلة وتعمل أوفلاين' : 'وضع عدم الاتصال المحلي'}
                className="hidden items-center gap-1.5 rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] px-3 py-1 text-xs font-semibold text-success lg:inline-flex"
              >
                {online ? (
                  <Database className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <WifiOff className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>محلي آمن</span>
              </span>
            )}

            <span className="hidden rounded-full border border-border bg-muted/70 px-3.5 py-1.5 text-xs font-medium text-muted-foreground md:inline-block">
              {todayFormatted}
            </span>

            <button
              type="button"
              onClick={() => persist({ theme: isDark ? 'light' : 'dark' })}
              title={t('layout.toggleTheme')}
              aria-label={t('layout.toggleTheme')}
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-card px-3 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isDark ? (
                <>
                  <Sun className="size-4 text-amber-400" strokeWidth={1.75} />
                  <span className="hidden sm:inline">نهاري</span>
                </>
              ) : (
                <>
                  <Moon className="size-4 text-primary" strokeWidth={1.75} />
                  <span className="hidden sm:inline">داكن</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto bg-background p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </AnimatedSidebarInset>
    </AnimatedSidebarProvider>
  );
}
