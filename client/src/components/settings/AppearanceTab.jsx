import { CheckCircle2, Moon, Sparkles, Sun, Type } from 'lucide-react';
import { PALETTE_OPTIONS } from '../../context/SettingsContext';
import { CARD_CLS, LABEL_CLS } from '../../lib/ui';

function Toggle({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-muted/40 px-4 py-3.5">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          checked ? 'bg-primary' : 'bg-muted'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4.5 w-4.5 rounded-full shadow transition-all ${
            checked ? 'start-[22px] bg-primary-foreground' : 'start-0.5 bg-card'
          }`}
        />
      </button>
    </div>
  );
}

export default function AppearanceTab({ settings, persist, t }) {
  const isDark = settings.theme === 'dark';

  const applyVisual = (patch) => {
    persist(patch);
  };

  return (
    <div className="space-y-6">
      {/* 4 Dual Light/Dark Themes */}
      <div className={`${CARD_CLS} space-y-6 p-6`}>
        <div>
          <label className={LABEL_CLS}>
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" strokeWidth={1.75} />
              اختر نظام المظهر اللوني (يدعم الوضع الفاتح والداكن)
            </span>
          </label>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {PALETTE_OPTIONS.map((pal) => {
              const active = (settings.palette || 'otts') === pal.id;
              const lightSample = pal.light;
              const darkSample = pal.dark;
              return (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() => applyVisual({ palette: pal.id })}
                  className={`group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border text-start transition-all ${
                    active
                      ? 'border-primary ring-2 ring-ring/30'
                      : 'border-border hover:border-primary/40'
                  }`}
                >
                  {/* Split Light + Dark Dual Preview */}
                  <div className="grid h-24 w-full grid-cols-2 border-b border-border">
                    <div
                      className="flex flex-col justify-between p-2.5"
                      style={{ backgroundColor: lightSample.bg }}
                    >
                      <div
                        className="flex items-center justify-between rounded px-2 py-1"
                        style={{ backgroundColor: lightSample.card }}
                      >
                        <span className="size-2 rounded-full" style={{ backgroundColor: lightSample.primary }} />
                        <span className="size-2 rounded-full" style={{ backgroundColor: lightSample.secondary }} />
                      </div>
                      <span
                        className="self-start rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: lightSample.primary, color: lightSample.primaryFg || '#FFFFFF' }}
                      >
                        فاتح
                      </span>
                    </div>

                    <div
                      className="flex flex-col justify-between p-2.5"
                      style={{ backgroundColor: darkSample.bg }}
                    >
                      <div
                        className="flex items-center justify-between rounded px-2 py-1"
                        style={{ backgroundColor: darkSample.card }}
                      >
                        <span className="size-2 rounded-full" style={{ backgroundColor: darkSample.primary }} />
                        <span className="size-2 rounded-full" style={{ backgroundColor: darkSample.secondary }} />
                      </div>
                      <span
                        className="self-start rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: darkSample.primary, color: darkSample.primaryFg || '#FFFFFF' }}
                      >
                        داكن
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-foreground">{pal.name}</span>
                      {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{pal.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Light / Dark Mode Switch */}
        <div>
          <label className={LABEL_CLS}>{t('settings.appearance.theme')}</label>
          <div className="grid grid-cols-2 gap-4 sm:max-w-md">
            {[
              {
                id: 'light',
                label: t('settings.appearance.lightMode'),
                icon: Sun,
                bg: (PALETTE_OPTIONS.find((p) => p.id === settings.palette) || PALETTE_OPTIONS[0]).light.bg,
                fg: (PALETTE_OPTIONS.find((p) => p.id === settings.palette) || PALETTE_OPTIONS[0]).light.primary,
              },
              {
                id: 'dark',
                label: t('settings.appearance.darkMode'),
                icon: Moon,
                bg: (PALETTE_OPTIONS.find((p) => p.id === settings.palette) || PALETTE_OPTIONS[0]).dark.bg,
                fg: (PALETTE_OPTIONS.find((p) => p.id === settings.palette) || PALETTE_OPTIONS[0]).dark.primary,
              },
            ].map((th) => (
              <button
                type="button"
                key={th.id}
                onClick={() => applyVisual({ theme: th.id })}
                className={`group overflow-hidden rounded-[var(--radius-card)] border text-start transition-all ${
                  (isDark ? 'dark' : 'light') === th.id
                    ? 'border-primary ring-2 ring-ring/30'
                    : 'border-border hover:border-primary/40'
                }`}
              >
                <div
                  className="flex h-20 items-center justify-center"
                  style={{ backgroundColor: th.bg, color: th.fg }}
                >
                  <th.icon className="h-6 w-6" strokeWidth={1.75} />
                </div>
                <div className="flex items-center justify-between border-t border-border bg-card px-4 py-2.5">
                  <span className="text-sm font-medium text-foreground">{th.label}</span>
                  {(isDark ? 'dark' : 'light') === th.id && (
                    <CheckCircle2 className="h-4 w-4 text-primary" strokeWidth={1.75} />
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Radius & Typography Scale */}
      <div className={`${CARD_CLS} grid gap-6 p-6 md:grid-cols-2`}>
        <div>
          <label className={LABEL_CLS}>{t('settings.appearance.radius')}</label>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'sharp', label: 'حادة', sample: 'rounded-sm' },
              { id: 'medium', label: 'متوسطة', sample: 'rounded-xl' },
              { id: 'pill', label: 'كبسولة Apple (18px)', sample: 'rounded-2xl' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => applyVisual({ radius: r.id })}
                className={`flex min-h-11 items-center justify-center gap-2 border px-3 py-2 text-xs font-semibold transition-colors ${r.sample} ${
                  (settings.radius || 'pill') === r.id
                    ? 'border-primary bg-accent text-accent-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={LABEL_CLS}>
            <span className="flex items-center gap-1.5">
              <Type className="h-4 w-4 text-primary" strokeWidth={1.75} />
              {t('settings.appearance.fontScale')}
            </span>
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'sm', label: 'صغير' },
              { id: 'md', label: 'قياسي' },
              { id: 'lg', label: 'كبير' },
            ].map((fs) => (
              <button
                key={fs.id}
                type="button"
                onClick={() => applyVisual({ fontScale: fs.id })}
                className={`min-h-11 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold transition-colors ${
                  (settings.fontScale || 'md') === fs.id
                    ? 'border-primary bg-accent text-accent-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {fs.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Layout & Visual Alerts */}
      <div className={`${CARD_CLS} space-y-3 p-6`}>
        <Toggle
          label={t('settings.appearance.sidebarCollapsed')}
          description={t('settings.appearance.sidebarCollapsedDesc')}
          checked={!!settings.sidebarCollapsedDefault}
          onChange={(v) => {
            try {
              localStorage.setItem('erp-otts:sidebar-collapsed', v ? '1' : '0');
            } catch {
              /* ignore */
            }
            applyVisual({ sidebarCollapsedDefault: v });
          }}
        />
        <Toggle
          label={t('settings.appearance.showStatusIndicator')}
          description={t('settings.appearance.showStatusIndicatorDesc')}
          checked={settings.showStatusIndicator !== false}
          onChange={(v) => applyVisual({ showStatusIndicator: v })}
        />
        <Toggle
          label={t('settings.appearance.lowStockAlerts')}
          description={t('settings.appearance.lowStockAlertsDesc')}
          checked={!!settings.lowStockAlerts}
          onChange={(v) => applyVisual({ lowStockAlerts: v })}
        />
        <Toggle
          label={t('settings.appearance.compactCards')}
          description={t('settings.appearance.compactCardsDesc')}
          checked={!!settings.compactCards}
          onChange={(v) => applyVisual({ compactCards: v })}
        />
      </div>
    </div>
  );
}
