import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  FileText,
  Settings,
  Search,
  BarChart3,
  Truck,
  Users,
} from 'lucide-react';
import {
  SolidActivity,
  SolidBarChart,
  SolidCalendar,
  SolidCart,
  SolidDashboard,
  SolidFileCheck,
  SolidFileText,
  SolidLayers,
  SolidList,
  SolidPackage,
  SolidPalette,
  SolidPlusCircle,
  SolidPrinter,
  SolidSearch,
  SolidSettings,
  SolidShield,
  SolidStore,
  SolidTruck,
  SolidUsers,
} from './SolidSidebarIcons';

/**
 * Single source of truth for all ERP-OTTS-VII navigation sections, quick actions,
 * and sub-items (15 branches). Reused by Expanded Sidebar, Floating Mini Rail,
 * Branch Flyout Card, and Mobile Bottom Dock.
 */
export const QUICK_ITEMS = [
  {
    id: 'search',
    to: '/products?focus=search',
    tKey: 'sidebar.search',
    solidIcon: SolidSearch,
    strokeIcon: Search,
    match: (p, qs) => p === '/products' && qs.get('focus') === 'search',
  },
  {
    id: 'zReport',
    to: '/pos?z=1',
    tKey: 'sidebar.zReport',
    solidIcon: SolidBarChart,
    strokeIcon: BarChart3,
    match: (p, qs) => p === '/pos' && qs.get('z') === '1',
  },
];

export const OPERATIONS_ITEMS = [
  {
    id: 'dashboard',
    to: '/',
    tKey: 'sidebar.dashboard',
    solidIcon: SolidDashboard,
    strokeIcon: LayoutDashboard,
    match: (p) => p === '/',
  },
  {
    id: 'pos',
    to: '/pos',
    tKey: 'sidebar.quickPos',
    solidIcon: SolidCart,
    strokeIcon: ShoppingCart,
    match: (p, qs) => p.startsWith('/pos') && qs.get('z') !== '1',
  },
];

export const MANAGEMENT_ITEMS = [
  {
    id: 'products',
    base: '/products',
    tKey: 'sidebar.products',
    solidIcon: SolidPackage,
    strokeIcon: Package,
    children: [
      {
        to: '/products',
        tKey: 'sidebar.sub.productList',
        solidIcon: SolidList,
        match: (p, qs) => p === '/products' && (!qs.get('tab') || qs.get('tab') === 'list'),
      },
      {
        to: '/products?tab=add',
        tKey: 'sidebar.sub.addProduct',
        solidIcon: SolidPlusCircle,
        match: (p, qs) => p === '/products' && qs.get('tab') === 'add',
      },
      {
        to: '/products?tab=stock',
        tKey: 'sidebar.sub.stock',
        solidIcon: SolidLayers,
        match: (p, qs) => p === '/products' && qs.get('tab') === 'stock',
      },
      {
        to: '/products?tab=movement',
        tKey: 'sidebar.sub.movement',
        solidIcon: SolidActivity,
        match: (p, qs) => p === '/products' && qs.get('tab') === 'movement',
      },
      {
        to: '/products?tab=print',
        tKey: 'sidebar.sub.printLabels',
        solidIcon: SolidPrinter,
        match: (p, qs) => p === '/products' && qs.get('tab') === 'print',
      },
    ],
  },
  {
    id: 'customers',
    base: '/customers',
    tKey: 'sidebar.customers',
    solidIcon: SolidUsers,
    strokeIcon: Users,
  },
  {
    id: 'suppliers',
    base: '/suppliers',
    tKey: 'sidebar.suppliers',
    solidIcon: SolidTruck,
    strokeIcon: Truck,
  },
  {
    id: 'reports',
    base: '/reports',
    tKey: 'sidebar.invoicesReports',
    solidIcon: SolidFileText,
    strokeIcon: FileText,
    children: [
      {
        to: '/reports?section=sales&type=daily',
        tKey: 'sidebar.sub.dailyReport',
        solidIcon: SolidCalendar,
        match: (p, qs) =>
          p === '/reports' &&
          (!qs.get('section') || qs.get('section') === 'sales') &&
          (qs.get('type') || 'daily') === 'daily',
      },
      {
        to: '/reports?section=sales&type=monthly',
        tKey: 'sidebar.sub.monthlyReport',
        solidIcon: SolidBarChart,
        match: (p, qs) =>
          p === '/reports' &&
          (!qs.get('section') || qs.get('section') === 'sales') &&
          qs.get('type') === 'monthly',
      },
      {
        to: '/reports?section=custom',
        tKey: 'sidebar.sub.customInvoices',
        solidIcon: SolidFileText,
        match: (p, qs) => p === '/reports' && qs.get('section') === 'custom',
      },
      {
        to: '/reports?section=templates',
        tKey: 'sidebar.sub.invoiceTemplates',
        solidIcon: SolidPalette,
        match: (p, qs) => p === '/reports' && qs.get('section') === 'templates',
      },
      {
        to: '/reports?section=accountant',
        tKey: 'sidebar.sub.accountantReport',
        solidIcon: SolidFileCheck,
        match: (p, qs) => p === '/reports' && qs.get('section') === 'accountant',
      },
    ],
  },
  {
    id: 'settings',
    base: '/settings',
    tKey: 'sidebar.settings',
    solidIcon: SolidSettings,
    strokeIcon: Settings,
    children: [
      {
        to: '/settings?tab=general',
        tKey: 'sidebar.sub.generalSettings',
        solidIcon: SolidSettings,
        match: (p, qs) => p === '/settings' && qs.get('tab') === 'general',
      },
      {
        to: '/settings?tab=appearance',
        tKey: 'sidebar.sub.appearanceSettings',
        solidIcon: SolidPalette,
        match: (p, qs) => p === '/settings' && qs.get('tab') === 'appearance',
      },
      {
        to: '/settings?tab=store',
        tKey: 'sidebar.sub.storeProfile',
        solidIcon: SolidStore,
        match: (p, qs) => p === '/settings' && (!qs.get('tab') || qs.get('tab') === 'store'),
      },
      {
        to: '/settings?tab=printer',
        tKey: 'sidebar.sub.printerEngine',
        solidIcon: SolidPrinter,
        match: (p, qs) => p === '/settings' && qs.get('tab') === 'printer',
      },
      {
        to: '/settings?tab=advanced',
        tKey: 'sidebar.sub.systemBackup',
        solidIcon: SolidShield,
        match: (p, qs) => p === '/settings' && qs.get('tab') === 'advanced',
      },
    ],
  },
];

export function matchRoute(pathname, base) {
  return base === '/' ? pathname === '/' : pathname.startsWith(base);
}
