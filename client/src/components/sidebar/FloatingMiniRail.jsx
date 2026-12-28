import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MANAGEMENT_ITEMS,
  OPERATIONS_ITEMS,
  QUICK_ITEMS,
  matchRoute,
} from './sidebarNav';
import { OttsLogoMark, SolidLogOut, SolidStore } from './SolidSidebarIcons';
import SidebarFlyoutCard from './SidebarFlyoutCard';

/**
 * Pure solid-icon rail button with ZERO chevrons/arrows and instant CSS hover tooltip.
 */
function RailButton({ icon: Icon, label, isActive, isOpen, onClick, styleVariant, side, danger }) {
  const isLit = isActive || isOpen;
  const radiusCls =
    styleVariant === 'capsule' ? 'rounded-full' : 'rounded-[13px]';

  let stateCls = 'text-muted-foreground hover:bg-muted/80 hover:text-foreground';
  if (danger) {
    stateCls =
      styleVariant === 'islands'
        ? 'bg-[var(--destructive-soft)] text-destructive hover:opacity-90'
        : 'text-destructive hover:bg-[var(--destructive-soft)]';
  } else if (isLit) {
    stateCls =
      styleVariant === 'islands'
        ? 'border border-border bg-accent text-accent-foreground'
        : 'bg-primary text-primary-foreground shadow-sm';
  }

  const tipSideCls =
    side === 'right'
      ? 'right-[calc(100%+12px)] translate-x-1'
      : 'left-[calc(100%+12px)] -translate-x-1';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={isOpen === undefined ? undefined : isOpen}
      aria-current={isActive ? 'page' : undefined}
      className={`group relative grid size-10 shrink-0 place-items-center outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring ${radiusCls} ${stateCls}`}
    >
      <Icon className="size-5" />
      {!isOpen && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1 text-xs font-semibold text-background opacity-0 shadow-md transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 ${tipSideCls}`}
        >
          {label}
        </span>
      )}
    </button>
  );
}

/**
 * Desktop & Tablet (md+) Floating Frosted Glass Mini Rail.
 * Supports 3 selectable styles from Settings -> Appearance:
 *   - 'grid-dock' (C - Default: rounded-square dock + 2x3 grid flyout card)
 *   - 'capsule'   (A: unified full-pill capsule + list flyout card)
 *   - 'islands'   (B: 3 detached glass islands + list flyout card)
 */
export default function FloatingMiniRail({
  styleVariant = 'grid-dock',
  side = 'right',
  storeTitle,
  storeLogo,
  palette,
  user,
  pathname,
  qs,
  onNavigate,
  onExpand,
  onLogout,
}) {
  const { t } = useTranslation();
  const [flyoutState, setFlyoutState] = useState({ item: null, anchorRect: null });

  const openSectionFlyout = (item, event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setFlyoutState((cur) =>
      cur.item?.id === item.id ? { item: null, anchorRect: null } : { item, anchorRect: rect }
    );
  };

  const closeFlyout = () => setFlyoutState({ item: null, anchorRect: null });

  const brandBox = (
    <button
      type="button"
      onClick={() => {
        closeFlyout();
        onExpand();
      }}
      title={t('sidebar.expandSidebar')}
      aria-label={t('sidebar.expandSidebar')}
      className={`grid size-10 shrink-0 place-items-center overflow-hidden rounded-[13px] outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring ${
        palette === 'otts' && !storeLogo
          ? 'bg-[#0F2A1D] text-[#F7F5EF] p-1'
          : 'bg-primary text-primary-foreground'
      }`}
    >
      {storeLogo ? (
        <img src={storeLogo} alt={storeTitle} className="h-full w-full object-cover" />
      ) : palette === 'otts' ? (
        <OttsLogoMark className="w-7 h-auto" />
      ) : (
        <SolidStore className="size-5" />
      )}
    </button>
  );

  const userAvatar = user ? (
    <span
      title={`${user.full_name || user.username} — ${user.role === 'admin' ? 'مدير النظام' : 'أمين الصندوق'}`}
      className={`grid size-9 shrink-0 place-items-center text-xs font-bold ${
        styleVariant === 'islands'
          ? 'rounded-full bg-primary text-primary-foreground'
          : 'rounded-full bg-accent text-accent-foreground'
      }`}
    >
      {(user.full_name || user.username || 'م').charAt(0)}
    </span>
  ) : null;

  const logoutBtn = (
    <RailButton
      icon={SolidLogOut}
      label={t('sidebar.logout')}
      onClick={() => {
        closeFlyout();
        onLogout();
      }}
      styleVariant={styleVariant}
      side={side}
      danger
    />
  );

  const renderQuick = () =>
    QUICK_ITEMS.map((it) => (
      <RailButton
        key={it.id}
        icon={it.solidIcon}
        label={t(it.tKey)}
        isActive={it.match(pathname, qs)}
        onClick={() => {
          closeFlyout();
          onNavigate(it.to);
        }}
        styleVariant={styleVariant}
        side={side}
      />
    ));

  const renderOps = () =>
    OPERATIONS_ITEMS.map((it) => (
      <RailButton
        key={it.id}
        icon={it.solidIcon}
        label={t(it.tKey)}
        isActive={it.match(pathname, qs)}
        onClick={() => {
          closeFlyout();
          onNavigate(it.to);
        }}
        styleVariant={styleVariant}
        side={side}
      />
    ));

  const renderMgmt = () =>
    MANAGEMENT_ITEMS.map((it) => {
      const hasChildren = Boolean(it.children?.length);
      const isActive = matchRoute(pathname, it.base);
      const isOpen = hasChildren ? flyoutState.item?.id === it.id : undefined;
      return (
        <RailButton
          key={it.id}
          icon={it.solidIcon}
          label={t(it.tKey)}
          isActive={isActive}
          isOpen={isOpen}
          onClick={(e) => {
            if (hasChildren) {
              openSectionFlyout(it, e);
            } else {
              closeFlyout();
              onNavigate(it.base);
            }
          }}
          styleVariant={styleVariant}
          side={side}
        />
      );
    });

  const asideOrderCls = side === 'right' ? 'ltr:order-last' : '';
  const asideWidthCls = styleVariant === 'grid-dock' ? 'w-[86px]' : 'w-[82px]';
  const shellRadiusCls = styleVariant === 'capsule' ? 'rounded-[28px]' : 'rounded-[22px]';

  return (
    <>
      <aside
        aria-label={storeTitle}
        data-mini-rail="true"
        data-side={side}
        data-style={styleVariant}
        className={`relative z-30 hidden h-dvh shrink-0 p-3 md:flex ${asideWidthCls} ${asideOrderCls}`}
      >
        {styleVariant === 'islands' ? (
          <div className="flex h-full w-full flex-col items-center justify-between gap-2 py-0.5 [@media(max-height:620px)]:overflow-y-auto">
            {/* Island 1: Brand + Quick Actions */}
            <div className="sidebar-glass-island flex w-full flex-col items-center gap-1 rounded-[20px] border border-border px-1.5 py-2">
              {brandBox}
              <div className="my-0.5 h-px w-6 bg-border" />
              {renderQuick()}
            </div>

            {/* Island 2: Operations + Management */}
            <div className="sidebar-glass-island flex w-full flex-col items-center gap-1 rounded-[22px] border border-border px-1.5 py-2">
              {renderOps()}
              <div className="my-0.5 h-px w-6 bg-border" />
              {renderMgmt()}
            </div>

            {/* Island 3: Profile + Logout */}
            <div className="sidebar-glass-island flex w-full flex-col items-center gap-1.5 rounded-[20px] border border-border px-1.5 py-2">
              {userAvatar}
              {logoutBtn}
            </div>
          </div>
        ) : (
          <div
            className={`sidebar-glass flex h-full w-full flex-col items-center justify-between border border-border px-1.5 py-2.5 ${shellRadiusCls}`}
          >
            <div className="flex flex-col items-center gap-1 [@media(max-height:620px)]:overflow-y-auto">
              {brandBox}
              <div className="my-1 h-px w-6 bg-border" />
              {renderQuick()}
              <div className="my-1 h-px w-6 bg-border" />
              {renderOps()}
              <div className="my-1 h-px w-6 bg-border" />
              {renderMgmt()}
            </div>

            <div className="mt-2 flex w-[76%] flex-col items-center gap-1.5 border-t border-border pt-2.5">
              {userAvatar}
              {logoutBtn}
            </div>
          </div>
        )}
      </aside>

      <SidebarFlyoutCard
        item={flyoutState.item}
        anchorRect={flyoutState.anchorRect}
        side={side}
        layout={styleVariant === 'grid-dock' ? 'grid' : 'list'}
        pathname={pathname}
        qs={qs}
        onSelectBranch={(to) => {
          closeFlyout();
          onNavigate(to);
        }}
        onClose={closeFlyout}
      />
    </>
  );
}
