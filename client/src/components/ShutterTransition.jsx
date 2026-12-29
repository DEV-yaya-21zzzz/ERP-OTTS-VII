import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';

/**
 * Roller-shutter transition used on login and logout.
 * run(swap): shutter drops -> swap() runs while the screen is covered -> shutter rises.
 * Only transform/opacity are animated so it stays smooth on weak POS machines.
 */
const ShutterContext = createContext({ run: async (swap) => swap?.() });

const CLOSE_MS = 0.65;
const OPEN_MS = 0.9;
const HOLD_MS = 180;
const SLAT_PX = 36;
const HIDDEN_Y = -108; // clears the 32px bottom shadow on viewports down to 600px tall
const TOP_BLEED_PX = 24; // covers top edge during the +1.2% settle bounce

const prefersReducedNow = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ShutterProvider({ children }) {
  const [active, setActive] = useState(false);
  const [reduced, setReduced] = useState(false);
  const osReduced = useReducedMotion() ?? false;
  const y = useMotionValue(HIDDEN_Y);
  const opacity = useMotionValue(0);
  const yPercent = useMotionTemplate`${y}%`;
  const busy = useRef(false);
  const mountedRef = useRef(true);
  const controlsRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controlsRef.current?.stop?.();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const blockKeys = (event) => {
      if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', blockKeys, true);
    return () => window.removeEventListener('keydown', blockKeys, true);
  }, [active]);

  const run = useCallback(
    async (swap, { preload } = {}) => {
      if (busy.current) return swap?.();
      busy.current = true;
      const reduce = osReduced || prefersReducedNow();
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setReduced(reduce);
      setActive(true);
      try {
        const warm = preload ? Promise.resolve(preload()).catch(() => {}) : null;
        if (reduce) {
          opacity.set(0);
          controlsRef.current = animate(opacity, 1, { duration: 0.15 });
          await controlsRef.current;
        } else {
          y.set(HIDDEN_Y);
          // drops fast, tiny settle at the bottom like a real shutter
          controlsRef.current = animate(y, 0, {
            type: 'tween',
            duration: CLOSE_MS,
            ease: [0.55, 0.05, 0.85, 0.45],
          });
          await controlsRef.current;
          controlsRef.current = animate(y, [0, 1.2, 0], { duration: 0.22, ease: 'easeOut' });
          await controlsRef.current;
        }
        const out = await swap?.();
        if (warm) await warm;
        await new Promise((resolve) => {
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            resolve();
          }, HOLD_MS);
        });
        if (reduce) {
          controlsRef.current = animate(opacity, 0, { duration: 0.15 });
          await controlsRef.current;
        } else {
          controlsRef.current = animate(y, HIDDEN_Y, {
            type: 'tween',
            duration: OPEN_MS,
            ease: [0.65, 0, 0.35, 1],
          });
          await controlsRef.current;
        }
        return out;
      } finally {
        controlsRef.current = null;
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        if (mountedRef.current) {
          setActive(false);
        }
        opacity.set(0);
        y.set(HIDDEN_Y);
        busy.current = false;
      }
    },
    [osReduced, y, opacity]
  );

  const value = useMemo(() => ({ run }), [run]);

  return (
    <ShutterContext.Provider value={value}>
      {children}
      {active && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[9999] overflow-hidden"
          style={{ pointerEvents: 'auto' }}
        >
          {reduced ? (
            <motion.div className="absolute inset-0 bg-background" style={{ opacity }} />
          ) : (
            <motion.div
              className="absolute inset-x-0 flex flex-col will-change-transform"
              style={{
                top: `-${TOP_BLEED_PX}px`,
                height: `calc(100vh + ${TOP_BLEED_PX}px)`,
                y: yPercent,
              }}
            >
              <div className="shrink-0 bg-card" style={{ height: `${TOP_BLEED_PX}px` }} />
              <div
                className="flex-1 bg-card"
                style={{
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${SLAT_PX - 2}px, var(--border) ${SLAT_PX - 2}px, var(--border) ${SLAT_PX}px), linear-gradient(to bottom, rgba(0,0,0,0.10), transparent 40%, rgba(0,0,0,0.12))`,
                }}
              />
              <div className="flex h-7 shrink-0 items-center justify-center border-t border-border bg-muted shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
                <span className="h-2 w-16 rounded-full bg-border" />
              </div>
            </motion.div>
          )}
        </div>
      )}
    </ShutterContext.Provider>
  );
}

export function useShutter() {
  return useContext(ShutterContext);
}
