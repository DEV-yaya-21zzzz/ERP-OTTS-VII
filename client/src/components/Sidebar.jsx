import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LogOut, Store, X } from 'lucide-react';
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
  useAnimatedSidebar,
} from '@/components/ui/animated-sidebar';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import {
  MANAGEMENT_ITEMS,
  OPERATIONS_ITEMS,
  QUICK_ITEMS,
  matchRoute,
} from './sidebar/sidebarNav';
import {
  OttsLogoMark,
  SolidLogOut,
  SolidStore,
} from './sidebar/SolidSidebarIcons';
import FloatingMiniRail from './sidebar/FloatingMiniRail';
import MobileBottomDock from './sidebar/MobileBottomDock';

export default function Sidebar({ mode = 'mini', onExpand }) {
  const { settings } = useSettings();
  const { logout, store, user } = useAuth();
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { isMobile } = useAnimatedSidebar();

  const qs = new URLSearchParams(search);
  const storeTitle = store?.store_name || settings.storeName || t('app.name');
  const storeLogo = settings.storeLogo || store?.store_logo || '';
  const side = settings.language === 'ar' ? 'right' : 'left';
  const useSolidIcons = (settings.sidebarIconStyle || 'fill') === 'fill';
  const miniStyle = ['grid-dock', 'capsule', 'islands'].includes(settings.sidebarMiniStyle)
    ? settings.sidebarMiniStyle
    : 'grid-dock';

  const [openSection, setOpenSection] = useState(() => {
    const active = MANAGEMENT_ITEMS.find((item) => matchRoute(pathname, item.base));
    return active ? active.base : null;
  });

  useEffect(() => {
    const active = MANAGEMENT_ITEMS.find((item) => matchRoute(pathname, item.base));
    if (active) setOpenSection(active.base);
  }, [pathname]);

  const renderNavIcon = (item) => {
    if (useSolidIcons) {
      const SolidIcon = item.solidIcon;
      return <SolidIcon className="size-4" />;
    }
    const StrokeIcon = item.strokeIcon;
    return <StrokeIcon className="size-4" strokeWidth={1.75} />;
  };

  const showFloatingRail = !isMobile && mode === 'mini';

  return (
    <>
      {showFloatingRail ? (
        <FloatingMiniRail
          styleVariant={miniStyle}
          side={side}
          storeTitle={storeTitle}
          storeLogo={storeLogo}
          palette={settings.palette}
          user={user}
          pathname={pathname}
          qs={qs}
          onNavigate={navigate}
          onExpand={onExpand}
          onLogout={logout}
        />
      ) : (
        <AnimatedSidebar
          ariaLabel={storeTitle}
          side={side}
          variant="sidebar"
          collapsible="offcanvas"
          className="min-h-0"
          panelClassName="h-full"
        >
          <AnimatedSidebarHeader className="border-b border-border p-3.5">
            <div className="flex min-h-11 items-center gap-3 overflow-hidden px-1">
              <div
                className={`grid size-9 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-control)] border ${
                  settings.palette === 'otts' && !storeLogo
                    ? 'border-primary/30 bg-[#0F2A1D] p-1 text-[#F7F5EF]'
                    : 'border-primary/20 bg-accent text-primary'
                }`}
              >
                {storeLogo ? (
                  <img
                    src={storeLogo}
                    alt={t('settings.storeProfile.logoAlt')}
                    className="h-full w-full object-cover"
                  />
                ) : settings.palette === 'otts' ? (
                  <OttsLogoMark className="w-7 h-auto" />
                ) : useSolidIcons ? (
                  <SolidStore className="size-4" />
                ) : (
                  <Store aria-hidden="true" className="size-4" strokeWidth={1.75} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-foreground">
                  {storeTitle}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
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
                  {QUICK_ITEMS.map((item) => (
                    <AnimatedSidebarMenuItem key={item.id}>
                      <AnimatedSidebarMenuButton
                        icon={renderNavIcon(item)}
                        isActive={item.match(pathname, qs)}
                        onSelect={() => navigate(item.to)}
                      >
                        {t(item.tKey)}
                      </AnimatedSidebarMenuButton>
                    </AnimatedSidebarMenuItem>
                  ))}
                </AnimatedSidebarMenu>
              </AnimatedSidebarGroupContent>
            </AnimatedSidebarGroup>

            <AnimatedSidebarGroup className="pt-1">
              <AnimatedSidebarGroupLabel>{t('sidebar.groups.operations')}</AnimatedSidebarGroupLabel>
              <AnimatedSidebarGroupContent>
                <AnimatedSidebarMenu>
                  {OPERATIONS_ITEMS.map((item) => (
                    <AnimatedSidebarMenuItem key={item.id}>
                      <AnimatedSidebarMenuButton
                        icon={renderNavIcon(item)}
                        isActive={item.match(pathname, qs)}
                        onSelect={() => navigate(item.to)}
                      >
                        {t(item.tKey)}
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
                  {MANAGEMENT_ITEMS.map((item) => {
                    const isGroupActive = matchRoute(pathname, item.base);
                    const isOpen = openSection === item.base;
                    if (!item.children) {
                      return (
                        <AnimatedSidebarMenuItem key={item.base}>
                          <AnimatedSidebarMenuButton
                            icon={renderNavIcon(item)}
                            isActive={isGroupActive}
                            onSelect={() => navigate(item.base)}
                          >
                            {t(item.tKey)}
                          </AnimatedSidebarMenuButton>
                        </AnimatedSidebarMenuItem>
                      );
                    }
                    return (
                      <AnimatedSidebarMenuItem key={item.base}>
                        <AnimatedSidebarMenuButton
                          icon={renderNavIcon(item)}
                          isActive={isGroupActive}
                          ariaExpanded={isOpen}
                          onSelect={() => {
                            setOpenSection((cur) => (cur === item.base ? null : item.base));
                            if (!isGroupActive) navigate(item.base);
                          }}
                        >
                          {t(item.tKey)}
                        </AnimatedSidebarMenuButton>
                        <AnimatedSidebarMenuSub open={isOpen}>
                          {item.children.map((sub) => {
                            const SubSolidIcon = sub.solidIcon;
                            return (
                              <AnimatedSidebarMenuSubItem key={sub.tKey}>
                                <AnimatedSidebarMenuSubButton
                                  icon={
                                    useSolidIcons && SubSolidIcon ? (
                                      <SubSolidIcon className="size-3.5" />
                                    ) : undefined
                                  }
                                  isActive={sub.match(pathname, qs)}
                                  onSelect={() => navigate(sub.to)}
                                >
                                  {t(sub.tKey)}
                                </AnimatedSidebarMenuSubButton>
                              </AnimatedSidebarMenuSubItem>
                            );
                          })}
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
              <div className="mb-1 flex items-center gap-2.5 rounded-xl bg-muted/60 px-3 py-2 text-xs">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 font-bold text-primary">
                  {(user.full_name || user.username || 'م').charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">
                    {user.full_name || user.username}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {user.role === 'admin' ? 'مدير النظام' : 'أمين الصندوق'}
                  </p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-start text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-[var(--destructive-soft)] hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
            >
              {useSolidIcons ? (
                <SolidLogOut className="size-4 shrink-0" />
              ) : (
                <LogOut aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
              )}
              <span className="truncate">{t('sidebar.logout')}</span>
            </button>
          </AnimatedSidebarFooter>

          <AnimatedSidebarRail />
        </AnimatedSidebar>
      )}

      {/* Mobile (< 768px) Floating Frosted Glass Bottom Dock */}
      <MobileBottomDock
        pathname={pathname}
        qs={qs}
        user={user}
        onNavigate={navigate}
        onLogout={logout}
      />
    </>
  );
}
