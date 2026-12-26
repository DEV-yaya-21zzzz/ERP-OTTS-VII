/**
 * Shared design-system class tokens honoring palette, theme, and radius variables.
 */
export const CARD_CLS =
  'rounded-[var(--radius-card)] border border-border bg-card text-card-foreground shadow-[var(--shadow-card)] transition-colors';

export const INPUT_AUTO_CLS =
  'min-h-10 rounded-[var(--radius-control)] border border-input bg-card px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-50';

export const INPUT_CLS = `w-full ${INPUT_AUTO_CLS}`;

export const LABEL_CLS = 'mb-1 block text-sm font-semibold text-foreground leading-relaxed';

export const MODAL_OVERLAY_CLS =
  'fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4';

export const MODAL_PANEL_CLS =
  'overflow-hidden rounded-[var(--radius-card)] border border-border bg-card text-card-foreground shadow-md';

export const SEGMENT_WRAP_CLS =
  'inline-flex max-w-full flex-wrap items-center gap-1 rounded-[var(--radius-card)] border border-border bg-muted/80 p-1';

export function segmentBtnCls(active) {
  return `inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] px-3 py-1 text-xs sm:text-sm transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
    active
      ? 'bg-card text-primary font-semibold'
      : 'font-normal text-muted-foreground hover:text-foreground'
  }`;
}

export const ALERT_ERROR_CLS =
  'flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-3.5 py-2.5 text-sm font-semibold text-destructive';

export const ALERT_SUCCESS_CLS =
  'flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-2.5 text-sm font-semibold text-success';

export const ALERT_WARNING_CLS =
  'flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-2.5 text-sm font-semibold text-warning';

export const SECONDARY_BTN_CLS =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-secondary px-3.5 py-1.5 text-sm font-medium text-secondary-foreground transition-colors duration-150 hover:bg-muted active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50';

export const BADGE_SUCCESS_CLS =
  'inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--success-border)] bg-[var(--success-soft)] px-2 py-0.5 text-xs font-semibold text-success';

export const BADGE_WARNING_CLS =
  'inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-2 py-0.5 text-xs font-semibold text-warning';

export const BADGE_DANGER_CLS =
  'inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-2 py-0.5 text-xs font-semibold text-destructive';

export const BADGE_PRIMARY_CLS =
  'inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-primary/25 bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground';

export const BADGE_NEUTRAL_CLS =
  'inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground';
