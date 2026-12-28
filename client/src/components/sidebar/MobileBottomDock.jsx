import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  MANAGEMENT_ITEMS,
  OPERATIONS_ITEMS,
  QUICK_ITEMS,
  matchRoute,
} from './sidebarNav';
import { SolidClose, SolidLogOut, SolidMore } from './SolidSidebarIcons';

const DOCK_DASHBOARD = OPERATIONS_ITEMS.find((i) => i.id === 'dashboard');
const DOCK_POS = OPERATIONS_ITEMS.find((i) => i.id === 'pos');
const DOCK_PRODUCTS = MANAGEMENT_ITEMS.find((i) => i.id === 'products');
const DOCK_REPORTS = MANAGEMENT_ITEMS.find((i) => i.id === 'reports');
const DOCK_SETTINGS = MANAGEMENT_ITEMS.find((i) => i.id === 'settings');
const DOCK_CUSTOMERS = MANAGEMENT_ITEMS.find((i) => i.id === 'customers');
const DOCK_SUPPLIERS = MANAGEMENT_ITEMS.find((i) => i.id === 'suppliers');

const DOCK_SLOTS = [DOCK_DASHBOARD, DOCK_POS, DOCK_PRODUCTS, DOCK_REPORTS, DOCK_SETTINGS];

/**
 * Mobile-only (< 768px) Floating Frosted Glass Bottom Dock.
 * Displays 5 core solid-fill icons + "More" button opening a frosted upward sheet
 * for branch sub-items, search, Z-report, customers, suppliers, profile, and logout.
 */
export default function MobileBottomDock({ pathname, qs, user, onNavigate, onLogout }) {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const [sheetKey, setSheetKey] = useState(null); // null | 'products' | 'reports' | 'settings' | 'more'

  const closeSheet = () => setSheetKey(null);

  useEffect(() => {
    if (!sheetKey) return;
    const onKey = (e) => {
      if (e.key === 'Escape') closeSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetKey]);

  const activeSectionItem =
    sheetKey === 'products'
      ? DOCK_PRODUCTS
      : sheetKey === 'reports'
        ? DOCK_REPORTS
        : sheetKey === 'settings'
          ? DOCK_SETTINGS
          : null;

  const isMoreActive =
    sheetKey === 'more' ||
    matchRoute(pathname, '/customers') ||
    matchRoute(pathname, '/suppliers') ||
    QUICK_ITEMS.some((q) => q.match(pathname, qs));

  const go = (to) => {
    closeSheet();
    onNavigate(to);
  };

  return (
    <>
      <nav
        aria-label={t('sidebar.mobileDockLabel')}
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
      >
        <div className="sidebar-glass mx-auto flex max-w-md items-center justify-between gap-1 rounded-[22px] border border-border px-2 py-1.5">
          {DOCK_SLOTS.map((item) => {
            const Icon = item.solidIcon;
            const hasChildren = Boolean(item.children?.length);
            const isActive = item.base ? matchRoute(pathname, item.base) : item.match(pathname, qs);
            const isOpen = hasChildren && sheetKey === item.id;
            const isLit = isActive || isOpen;

            return (
              <button
                key={item.id}
                type="button"
                aria-label={t(item.tKey)}
                aria-expanded={hasChildren ? isOpen : undefined}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (hasChildren) {
                    setSheetKey((cur) => (cur === item.id ? null : item.id));
                  } else {
                    go(item.to);
                  }
                }}
                className={`grid size-11 shrink-0 place-items-center rounded-2xl outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring ${
                  isLit
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                }`}
              >
                <Icon className="size-5" />
              </button>
            );
          })}

          <button
            type="button"
            aria-label={t('sidebar.more')}
            aria-expanded={sheetKey === 'more'}
            onClick={() => setSheetKey((cur) => (cur === 'more' ? null : 'more'))}
            className={`grid size-11 shrink-0 place-items-center rounded-2xl outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring ${
              isMoreActive
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
            }`}
          >
            <SolidMore className="size-5" />
          </button>
        </div>
      </nav>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {sheetKey ? (
              <div className="fixed inset-0 z-50 md:hidden">
                <motion.button
                  type="button"
                  aria-label={t('sidebar.closeMenu')}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0.08 : 0.16 }}
                  onClick={closeSheet}
                  className="fixed inset-0 bg-black/35"
                />

                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label={activeSectionItem ? t(activeSectionItem.tKey) : t('sidebar.more')}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.98 }}
                  animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
                  transition={{ duration: reduce ? 0.1 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="sidebar-flyout-glass fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] mx-auto max-w-md rounded-[22px] border border-border p-3.5 text-foreground will-change-transform"
                >
                  {activeSectionItem ? (
                    <>
                      <div className="mb-3 flex items-center justify-between gap-2 border-b border-border pb-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                            <activeSectionItem.solidIcon className="size-4" />
                          </span>
                          <div>
                            <p className="text-sm font-bold leading-tight text-foreground">
                              {t(activeSectionItem.tKey)}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {t('sidebar.branchCount', { count: activeSectionItem.children.length })}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={closeSheet}
                          aria-label={t('sidebar.closeMenu')}
                          className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <SolidClose className="size-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {activeSectionItem.children.map((sub, idx) => {
                          const SubIcon = sub.solidIcon;
                          const isActive = sub.match(pathname, qs);
                          const spanFull =
                            idx === activeSectionItem.children.length - 1 &&
                            activeSectionItem.children.length % 2 === 1;
                          return (
                            <button
                              key={sub.to}
                              type="button"
                              onClick={() => go(sub.to)}
                              className={`flex min-h-12 items-center gap-2.5 rounded-2xl border p-3 text-start transition-colors ${
                                spanFull ? 'col-span-2' : ''
                              } ${
                                isActive
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-muted/65 text-foreground hover:bg-accent'
                              }`}
                            >
                              <span
                                className={`grid size-8 shrink-0 place-items-center rounded-xl ${
                                  isActive
                                    ? 'bg-primary-foreground/20 text-primary-foreground'
                                    : 'bg-accent text-accent-foreground'
                                }`}
                              >
                                <SubIcon className="size-4" />
                              </span>
                              <span className="min-w-0 truncate text-xs font-bold">
                                {t(sub.tKey)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mb-3 flex items-center justify-between gap-2 border-b border-border pb-2.5">
                        <p className="text-sm font-bold text-foreground">{t('sidebar.more')}</p>
                        <button
                          type="button"
                          onClick={closeSheet}
                          aria-label={t('sidebar.closeMenu')}
                          className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <SolidClose className="size-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {[...QUICK_ITEMS, DOCK_CUSTOMERS, DOCK_SUPPLIERS].map((item) => {
                          const ItemIcon = item.solidIcon;
                          const to = item.to || item.base;
                          const isActive = item.match
                            ? item.match(pathname, qs)
                            : matchRoute(pathname, item.base);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => go(to)}
                              className={`flex min-h-12 items-center gap-2.5 rounded-2xl border p-3 text-start transition-colors ${
                                isActive
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-muted/65 text-foreground hover:bg-accent'
                              }`}
                            >
                              <span
                                className={`grid size-8 shrink-0 place-items-center rounded-xl ${
                                  isActive
                                    ? 'bg-primary-foreground/20 text-primary-foreground'
                                    : 'bg-accent text-accent-foreground'
                                }`}
                              >
                                <ItemIcon className="size-4" />
                              </span>
                              <span className="min-w-0 truncate text-xs font-bold">
                                {t(item.tKey)}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                        {user ? (
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                              {(user.full_name || user.username || 'م').charAt(0)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-foreground">
                                {user.full_name || user.username}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {user.role === 'admin' ? 'مدير النظام' : 'أمين الصندوق'}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            closeSheet();
                            onLogout();
                          }}
                          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--destructive-soft)] px-3 text-xs font-bold text-destructive"
                        >
                          <SolidLogOut className="size-4" />
                          <span>{t('sidebar.logout')}</span>
                        </button>
                      </div>
                    </>
                  )}
                </motion.div>
              </div>
            ) : null}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
