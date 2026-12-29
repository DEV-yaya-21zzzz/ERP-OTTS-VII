import { motion } from 'motion/react';
import { BRAND, SPRINGS } from '../tokens';
import { AnimatedErpOttsLogo, OttsOfficialMark } from '../components/BrandMarks';

export default function Slide05MotionAndHero({ playKey }) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#0F2A1D] px-14 py-12 text-center text-[#F7F5EF]">
      {/* Animated 59.5° diagonal hero backdrop wipes */}
      <motion.div
        initial={{ x: '-35%', opacity: 0 }}
        animate={{ x: '0%', opacity: 1 }}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute -right-40 top-0 h-full w-[45%] bg-[#143A26]/70"
        style={{ transform: 'skewX(-30.5deg)' }}
      />
      <motion.div
        initial={{ x: '35%', opacity: 0 }}
        animate={{ x: '0%', opacity: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute -left-48 top-0 h-full w-[38%] bg-[#09130E]/70"
        style={{ transform: 'skewX(-30.5deg)' }}
      />

      <div className="relative z-10 flex flex-col items-center gap-5">
        <span dir="ltr" className="rounded-full border border-[#EFE8DA]/20 bg-[#12241C] px-4 py-1 text-xs font-bold text-[#B6E04A]">
          05 / 05 · Launch Hero End-Card · {BRAND.website}
        </span>

        <div className="grid h-44 w-44 place-items-center rounded-[38px] bg-[#F7F5EF] p-4">
          <AnimatedErpOttsLogo className="h-full w-full" playKey={playKey} />
        </div>

        <motion.div
          initial={{ y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...SPRINGS.hero, delay: 0.25 }}
          className="space-y-2"
        >
          <h2 dir="ltr" className="text-5xl font-bold tracking-tight">ERP-OTTS</h2>
          <p className="text-lg font-medium text-[#EFE8DA]/90">{BRAND.taglineAr}</p>
        </motion.div>

        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ ...SPRINGS.crisp, delay: 0.42 }}
          className="flex flex-wrap items-center justify-center gap-3 pt-1"
        >
          <span className="rounded-full bg-[#B6E04A] px-6 py-2.5 text-sm font-bold text-[#0F2A1D]">
            قريباً للتحميل على <span dir="ltr">{BRAND.website}</span>
          </span>
          <span dir="ltr" className="rounded-full border border-[#EFE8DA]/25 px-4 py-2 text-xs font-semibold text-[#EFE8DA]">
            Windows Setup · 100% Offline SQLite
          </span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.88 }}
          transition={{ delay: 0.6 }}
          className="mt-2 flex items-center gap-3 text-xs text-[#EFE8DA]"
        >
          <OttsOfficialMark className="h-auto w-14 text-[#F7F5EF]" />
          <span className="h-3 w-px bg-[#EFE8DA]/30" />
          <span dir="ltr">Motion: Spring (120 / 14) · 59.5° Wipe · Rear Parallax</span>
        </motion.div>
      </div>
    </div>
  );
}
