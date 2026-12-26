import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  FileText,
  Settings,
  LogOut,
  Search,
  BarChart3,
  Store,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  AnimatedSidebar,
  AnimatedSidebarClose,
  AnimatedSidebarContent,
  AnimatedSidebarFooter,
  AnimatedSidebarGroup,
  AnimatedSidebarGroupContent,
  AnimatedSidebarGroupLabel,
  AnimatedSidebarHeader,
  AnimatedSidebarMenu,
  AnimatedSidebarMenuButton,
  AnimatedSidebarMenuItem,
  AnimatedSidebarMenuSub,
  AnimatedSidebarMenuSubButton,
  AnimatedSidebarMenuSubItem,
  AnimatedSidebarRail,
} from '@/components/ui/animated-sidebar';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';

const OPERATIONS_ITEMS = [
  { to: '/', tKey: 'sidebar.dashboard', icon: LayoutDashboard },
  { to: '/pos', tKey: 'sidebar.quickPos', icon: ShoppingCart },
];

const MANAGEMENT_ITEMS = [
  {
    base: '/products',
    tKey: 'sidebar.products',
    icon: Package,
    children: [
      { to: '/products', tKey: 'sidebar.sub.productList', match: (p, qs) => p === '/products' && (!qs.get('tab') || qs.get('tab') === 'list') },
      { to: '/products?tab=add', tKey: 'sidebar.sub.addProduct', match: (p, qs) => p === '/products' && qs.get('tab') === 'add' },
      { to: '/products?tab=stock', tKey: 'sidebar.sub.stock', match: (p, qs) => p === '/products' && qs.get('tab') === 'stock' },
      { to: '/products?tab=movement', tKey: 'sidebar.sub.movement', match: (p, qs) => p === '/products' && qs.get('tab') === 'movement' },
      { to: '/products?tab=print', tKey: 'sidebar.sub.printLabels', match: (p, qs) => p === '/products' && qs.get('tab') === 'print' },
    ],
  },
  {
    base: '/customers',
    tKey: 'sidebar.customers',
    icon: Users,
  },
  {
    base: '/suppliers',
    tKey: 'sidebar.suppliers',
    icon: Truck,
  },
  {
    base: '/reports',
    tKey: 'sidebar.invoicesReports',
    icon: FileText,
    children: [
      { to: '/reports?section=sales&type=daily', tKey: 'sidebar.sub.dailyReport', match: (p, qs) => p === '/reports' && (!qs.get('section') || qs.get('section') === 'sales') && (qs.get('type') || 'daily') === 'daily' },
      { to: '/reports?section=sales&type=monthly', tKey: 'sidebar.sub.monthlyReport', match: (p, qs) => p === '/reports' && (!qs.get('section') || qs.get('section') === 'sales') && qs.get('type') === 'monthly' },
      { to: '/reports?section=custom', tKey: 'sidebar.sub.customInvoices', match: (p, qs) => p === '/reports' && qs.get('section') === 'custom' },
      { to: '/reports?section=templates', tKey: 'sidebar.sub.invoiceTemplates', match: (p, qs) => p === '/reports' && qs.get('section') === 'templates' },
      { to: '/reports?section=accountant', tKey: 'sidebar.sub.accountantReport', match: (p, qs) => p === '/reports' && qs.get('section') === 'accountant' },
    ],
  },
  {
    base: '/settings',
    tKey: 'sidebar.settings',
    icon: Settings,
    children: [
      { to: '/settings?tab=general', tKey: 'sidebar.sub.generalSettings', match: (p, qs) => p === '/settings' && qs.get('tab') === 'general' },
      { to: '/settings?tab=appearance', tKey: 'sidebar.sub.appearanceSettings', match: (p, qs) => p === '/settings' && qs.get('tab') === 'appearance' },
      { to: '/settings?tab=store', tKey: 'sidebar.sub.storeProfile', match: (p, qs) => p === '/settings' && (!qs.get('tab') || qs.get('tab') === 'store') },
      { to: '/settings?tab=printer', tKey: 'sidebar.sub.printerEngine', match: (p, qs) => p === '/settings' && qs.get('tab') === 'printer' },
      { to: '/settings?tab=advanced', tKey: 'sidebar.sub.systemBackup', match: (p, qs) => p === '/settings' && qs.get('tab') === 'advanced' },
    ],
  },
];

function matchRoute(pathname, base) {
  return base === '/' ? pathname === '/' : pathname.startsWith(base);
}

export default function Sidebar() {
  const { settings } = useSettings();
  const { logout, store, user } = useAuth();
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  const qs = new URLSearchParams(search);
  const storeTitle = store?.store_name || settings.storeName || t('app.name');

  const [openSection, setOpenSection] = useState(() => {
    const active = MANAGEMENT_ITEMS.find((item) => matchRoute(pathname, item.base));
    return active ? active.base : null;
  });

  useEffect(() => {
    const active = MANAGEMENT_ITEMS.find((item) => matchRoute(pathname, item.base));
    if (active) setOpenSection(active.base);
  }, [pathname]);

  return (
      <AnimatedSidebar
      ariaLabel={storeTitle}
      side={settings.language === 'ar' ? 'right' : 'left'}
      variant="sidebar"
      collapsible="offcanvas"
      className="min-h-0"
      panelClassName="h-full"
    >
      <AnimatedSidebarHeader className="border-b border-border p-3.5">
        <div className="flex min-h-11 items-center gap-3 overflow-hidden px-1">
          <div className={`grid size-9 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-control)] border ${settings.palette === 'otts' && !(settings.storeLogo || store?.store_logo) ? 'border-primary/30 bg-[#0F2A1D] text-[#F7F5EF] p-1' : 'border-primary/20 bg-accent text-primary'}`}>
            {settings.storeLogo || store?.store_logo ? (
              <img
                src={settings.storeLogo || store?.store_logo}
                alt={t('settings.storeProfile.logoAlt')}
                className="h-full w-full object-cover"
              />
            ) : settings.palette === 'otts' ? (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280.60 100.00" className="w-7 h-auto" role="img" aria-label="OTTS Groupe" style={{ direction: 'ltr' }}>
                <g fill="currentColor">
                  <path d="M 59.21,0.00 H 259.55 A 21.05,21.05 0 0 1 277.47,32.10 H 84.22 L 65.65,63.63 H 20.93 L 39.50,32.10 H 24.91 L 36.00,13.27 A 26.94,26.94 0 0 1 59.21,0.00 Z" />
                  <path d="M 18.91,67.90 H 212.16 L 230.74,36.37 H 275.45 L 256.88,67.90 H 271.48 L 260.39,86.73 A 26.94,26.94 0 0 1 237.17,100.00 H 0.00 Z" />
                </g>
              </svg>
            ) : (
              <Store aria-hidden="true" className="size-4" strokeWidth={1.75} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-foreground">
              {storeTitle}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {t('sidebar.tagline')}
            </span>
          </div>
          <AnimatedSidebarClose className="ms-auto size-9 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden">
            <X aria-hidden="true" className="size-4" strokeWidth={1.75} />
          </AnimatedSidebarClose>
        </div>
      </AnimatedSidebarHeader>

      <AnimatedSidebarContent className="px-2.5 pt-3">
        <AnimatedSidebarGroup className="pb-2">
          <AnimatedSidebarGroupContent>
            <AnimatedSidebarMenu>
              <AnimatedSidebarMenuItem>
                <AnimatedSidebarMenuButton
                  icon={<Search className="size-4" strokeWidth={1.75} />}
                  isActive={pathname === '/products' && qs.get('focus') === 'search'}
                  onSelect={() => navigate('/products?focus=search')}
                >
                  {t('sidebar.search')}
                </AnimatedSidebarMenuButton>
              </AnimatedSidebarMenuItem>
              <AnimatedSidebarMenuItem>
                <AnimatedSidebarMenuButton
                  icon={<BarChart3 className="size-4" strokeWidth={1.75} />}
                  isActive={pathname === '/pos' && qs.get('z') === '1'}
                  onSelect={() => navigate('/pos?z=1')}
                >
                  {t('sidebar.zReport')}
                </AnimatedSidebarMenuButton>
              </AnimatedSidebarMenuItem>
            </AnimatedSidebarMenu>
          </AnimatedSidebarGroupContent>
        </AnimatedSidebarGroup>

        <AnimatedSidebarGroup className="pt-1">
          <AnimatedSidebarGroupLabel>{t('sidebar.groups.operations')}</AnimatedSidebarGroupLabel>
          <AnimatedSidebarGroupContent>
            <AnimatedSidebarMenu>
              {OPERATIONS_ITEMS.map(({ to, tKey, icon: Icon }) => (
                <AnimatedSidebarMenuItem key={to}>
                  <AnimatedSidebarMenuButton
                    icon={<Icon className="size-4" strokeWidth={1.75} />}
                    isActive={matchRoute(pathname, to) && !(to === '/pos' && qs.get('z') === '1')}
                    onSelect={() => navigate(to)}
                  >
                    {t(tKey)}
                  </AnimatedSidebarMenuButton>
                </AnimatedSidebarMenuItem>
              ))}
            </AnimatedSidebarMenu>
          </AnimatedSidebarGroupContent>
        </AnimatedSidebarGroup>

        <AnimatedSidebarGroup className="pt-1">
          <AnimatedSidebarGroupLabel>{t('sidebar.groups.management')}</AnimatedSidebarGroupLabel>
          <AnimatedSidebarGroupContent>
            <AnimatedSidebarMenu>
              {MANAGEMENT_ITEMS.map(({ base, tKey, icon: Icon, children }) => {
                const isGroupActive = matchRoute(pathname, base);
                const isOpen = openSection === base;
                if (!children) {
                  return (
                    <AnimatedSidebarMenuItem key={base}>
                      <AnimatedSidebarMenuButton
                        icon={<Icon className="size-4" strokeWidth={1.75} />}
                        isActive={isGroupActive}
                        onSelect={() => navigate(base)}
                      >
                        {t(tKey)}
                      </AnimatedSidebarMenuButton>
                    </AnimatedSidebarMenuItem>
                  );
                }
                return (
                  <AnimatedSidebarMenuItem key={base}>
                    <AnimatedSidebarMenuButton
                      icon={<Icon className="size-4" strokeWidth={1.75} />}
                      isActive={isGroupActive}
                      ariaExpanded={isOpen}
                      onSelect={() => {
                        setOpenSection((cur) => (cur === base ? null : base));
                        if (!isGroupActive) navigate(base);
                      }}
                    >
                      {t(tKey)}
                    </AnimatedSidebarMenuButton>
                    <AnimatedSidebarMenuSub open={isOpen}>
                      {children.map((sub) => (
                        <AnimatedSidebarMenuSubItem key={sub.tKey}>
                          <AnimatedSidebarMenuSubButton
                            isActive={sub.match(pathname, qs)}
                            onSelect={() => navigate(sub.to)}
                          >
                            {t(sub.tKey)}
                          </AnimatedSidebarMenuSubButton>
                        </AnimatedSidebarMenuSubItem>
                      ))}
                    </AnimatedSidebarMenuSub>
                  </AnimatedSidebarMenuItem>
                );
              })}
            </AnimatedSidebarMenu>
          </AnimatedSidebarGroupContent>
        </AnimatedSidebarGroup>
      </AnimatedSidebarContent>

      <AnimatedSidebarFooter className="p-3">
        {user && (
          <div className="mb-1 flex items-center gap-2.5 rounded-[var(--radius-control)] bg-muted/60 px-3 py-2 text-xs">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 font-bold text-primary">
              {(user.full_name || user.username || 'م').charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-foreground">{user.full_name || user.username}</p>
              <p className="truncate text-xs text-muted-foreground">
                {user.role === 'admin' ? 'مدير النظام' : 'أمين الصندوق'}
              </p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          className="flex min-h-9 w-full items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-start text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-[var(--destructive-soft)] hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
          <span className="truncate">{t('sidebar.logout')}</span>
        </button>
      </AnimatedSidebarFooter>

      <AnimatedSidebarRail />
    </AnimatedSidebar>
  );
}
