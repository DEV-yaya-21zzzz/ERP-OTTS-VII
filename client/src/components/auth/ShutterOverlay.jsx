import { motion, AnimatePresence } from 'motion/react';
import { ErpOttsLogo } from '../sidebar/SolidSidebarIcons';

const LABELS = {
  login: {
    title: 'جارٍ فتح النظام…',
    sub: 'تجهيز لوحة التحكم ونقطة البيع',
  },
  setup: {
    title: 'مرحباً بك في ERP-OTTS',
    sub: 'جارٍ تهيئة متجرك وقاعدة البيانات المحلية…',
  },
  logout: {
    title: 'جارٍ إغلاق الجلسة…',
    sub: 'حفظ الحالة والعودة إلى شاشة الدخول',
  },
};

/**
 * Full-screen OTTS Groupe "Shutter Down / Shutter Up" curtain used on login,
 * first-run setup completion, and logout.
 * Uses Option 03 brand identity (Forest Deep #0F2A1D, 59.5° accent plane,
 * Growth Lime #B6E04A bottom slat edge) and respects prefers-reduced-motion.
 */
export default function ShutterOverlay({ phase = 'idle', mode = 'login' }) {
  const isVisible = phase !== 'idle';
  const copy = LABELS[mode] || LABELS.login;

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const targetY = phase === 'closing' || phase === 'hold' ? '0%' : '-105%';

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="otts-shutter"
          aria-hidden="true"
          className="pointer-events-auto fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden bg-[#0F2A1D] text-[#F7F5EF]"
          initial={prefersReduced ? { opacity: 0 } : { y: '-105%', opacity: 1 }}
          animate={
            prefersReduced
              ? { opacity: phase === 'opening' ? 0 : 1 }
              : { y: targetY, opacity: 1 }
          }
          exit={prefersReduced ? { opacity: 0 } : { y: '-105%', opacity: 1 }}
          transition={
            prefersReduced
              ? { duration: 0.2 }
              : phase === 'closing'
                ? { duration: 0.42, ease: [0.22, 1, 0.36, 1] }
                : phase === 'opening'
                  ? { duration: 0.52, ease: [0.65, 0, 0.35, 1] }
                  : { duration: 0.1 }
          }
        >
          {/* Architectural 59.5° subtle flat backdrop slats */}
          <div
            className="pointer-events-none absolute -right-40 top-0 h-full w-[42%] bg-[#143A26]/75"
            style={{ transform: 'skewX(-30.5deg)' }}
          />
          <div
            className="pointer-events-none absolute -left-48 top-0 h-full w-[34%] bg-[#09130E]/70"
            style={{ transform: 'skewX(-30.5deg)' }}
          />

          {/* Horizontal shutter ribbing (subtle architectural texture) */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, #F7F5EF 0px, #F7F5EF 1px, transparent 1px, transparent 18px)',
            }}
          />

          {/* Center Emblem & Status */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{
              opacity: phase === 'opening' ? 0 : 1,
              scale: phase === 'opening' ? 0.96 : 1,
            }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center gap-4 text-center"
          >
            <div className="grid size-24 place-items-center rounded-[26px] bg-[#F7F5EF] p-3">
              <ErpOttsLogo className="h-full w-full" />
            </div>

            <div>
              <div dir="ltr" className="text-2xl font-bold tracking-tight text-[#F7F5EF]">
                ERP-OTTS
              </div>
              <p className="mt-1.5 text-sm font-semibold text-[#B6E04A]">{copy.title}</p>
              <p className="mt-0.5 text-xs text-[#EFE8DA]/75">{copy.sub}</p>
            </div>
          </motion.div>

          {/* Bottom leading shutter bar (Growth Lime precision edge) */}
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-[#1F5A3A]">
            <div className="mx-auto h-full w-40 bg-[#B6E04A]" style={{ transform: 'skewX(-30.5deg)' }} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
