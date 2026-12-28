import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { SolidClose } from './SolidSidebarIcons';

const VIEWPORT_MARGIN = 12;

/**
 * Single shared floating frosted-glass flyout card rendered via portal.
 * Mounts only ONE node in the DOM regardless of how many sections exist.
 * Animates opacity + transform only (never backdrop-filter) for smooth GPU rendering.
 */
export default function SidebarFlyoutCard({
  item,
  anchorRect,
  side = 'right',
  layout = 'grid', // 'grid' (Design C) | 'list' (Designs A & B)
  pathname,
  qs,
  onSelectBranch,
  onClose,
}) {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const cardRef = useRef(null);
  const [top, setTop] = useState(16);

  const isGrid = layout === 'grid';
  const cardWidth = isGrid ? 316 : 256;

  useLayoutEffect(() => {
    if (!item || !anchorRect) return;
    const el = cardRef.current;
    const estHeight = el?.offsetHeight || (isGrid ? 280 : 296);
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - estHeight - VIEWPORT_MARGIN);
    const clampedTop = Math.min(Math.max(VIEWPORT_MARGIN, anchorRect.top - 10), maxTop);
    setTop(clampedTop);
  }, [item, anchorRect, isGrid]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const handlePointerDown = (e) => {
      if (cardRef.current?.contains(e.target)) return;
      if (e.target.closest?.('[data-mini-rail="true"]')) return;
      onClose();
    };
    const handleResize = () => onClose();

    window.addEventListener('keydown', handleKey);
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [item, onClose]);

  if (typeof document === 'undefined') return null;

  const SectionIcon = item?.solidIcon;
  const horizontalStyle =
    side === 'right'
      ? { right: `${Math.max(8, window.innerWidth - (anchorRect?.left ?? 80) + 12)}px` }
      : { left: `${Math.max(8, (anchorRect?.right ?? 80) + 12)}px` };

  const enterOffsetX = side === 'right' ? 10 : -10;

  return createPortal(
    <AnimatePresence>
      {item && anchorRect ? (
        <motion.div
          ref={cardRef}
          key={item.id}
          role="dialog"
          aria-label={t(item.tKey)}
          data-flyout-card="true"
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: enterOffsetX, scale: 0.96 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: enterOffsetX, scale: 0.97 }}
          transition={{ duration: reduce ? 0.1 : 0.17, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'fixed',
            top: `${top}px`,
            width: `${cardWidth}px`,
            maxWidth: 'calc(100vw - 96px)',
            zIndex: 60,
            ...horizontalStyle,
          }}
          className="sidebar-flyout-glass rounded-[20px] border border-border p-3 text-foreground will-change-transform"
        >
          {/* Header */}
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-border pb-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                {SectionIcon ? <SectionIcon className="size-4" /> : null}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight text-foreground">
                  {t(item.tKey)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t('sidebar.branchCount', { count: item.children.length })}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('sidebar.closeMenu')}
              className="grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <SolidClose className="size-4" />
            </button>
          </div>

          {/* Grid layout (Design C - default) */}
          {isGrid ? (
            <div className="grid grid-cols-2 gap-2">
              {item.children.map((sub, idx) => {
                const SubIcon = sub.solidIcon;
                const isActive = sub.match(pathname, qs);
                const spanFull = idx === item.children.length - 1 && item.children.length % 2 === 1;
                return (
                  <button
                    key={sub.to}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onSelectBranch(sub.to)}
                    className={`group rounded-2xl border p-3 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                      spanFull ? 'col-span-2 flex items-center gap-3' : 'flex flex-col items-start gap-2'
                    } ${
                      isActive
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/75 text-foreground hover:bg-accent hover:text-accent-foreground'
                    }`}
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-xl transition-colors ${
                        isActive
                          ? 'bg-primary-foreground/20 text-primary-foreground'
                          : 'bg-accent text-accent-foreground'
                      }`}
                    >
                      {SubIcon ? <SubIcon className="size-4" /> : null}
                    </span>
                    <span className="min-w-0 truncate text-xs font-bold leading-snug">
                      {t(sub.tKey)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            /* List layout (Designs A & B) */
            <ul className="space-y-1">
              {item.children.map((sub) => {
                const SubIcon = sub.solidIcon;
                const isActive = sub.match(pathname, qs);
                return (
                  <li key={sub.to}>
                    <button
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => onSelectBranch(sub.to)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                        isActive
                          ? 'bg-primary text-primary-foreground'
                          : 'text-foreground hover:bg-accent hover:text-accent-foreground'
                      }`}
                    >
                      <span
                        className={`grid size-7 shrink-0 place-items-center rounded-lg ${
                          isActive
                            ? 'bg-primary-foreground/20 text-primary-foreground'
                            : 'bg-accent text-accent-foreground'
                        }`}
                      >
                        {SubIcon ? <SubIcon className="size-4" /> : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{t(sub.tKey)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
