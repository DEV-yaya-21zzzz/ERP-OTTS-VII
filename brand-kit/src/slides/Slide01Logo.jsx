import { motion } from 'motion/react';
import { BRAND, SPRINGS } from '../tokens';
import { AnimatedErpOttsLogo } from '../components/BrandMarks';

export default function Slide01Logo({ playKey }) {
  return (
    <div className="relative flex h-full w-full items-center justify-between overflow-hidden bg-[#F7F5EF] px-14 py-12 text-[#0F2A1D]">
      {/* Subtle 59.5° architectural rear guide planes */}
      <motion.div
        initial={{ x: 140, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ ...SPRINGS.hero, delay: 0.08 }}
        className="pointer-events-none absolute -left-24 top-0 h-full w-[38%] bg-[#EFE8DA]/75"
        style={{ transform: 'skewX(-30.5deg)' }}
      />
      <motion.div
        initial={{ scaleY: 0 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute right-[48%] top-0 h-full w-px bg-[#0F2A1D]/10"
        style={{ transform: 'skewX(-30.5deg)' }}
      />

      {/* Copy column (RTL right) */}
      <div className="relative z-10 max-w-[52%] space-y-5">
        <motion.div
          initial={{ y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={SPRINGS.crisp}
          className="inline-flex items-center gap-2.5 rounded-full border border-[#0F2A1D]/15 bg-white px-4 py-1.5 text-xs font-bold text-[#1F5A3A]"
        >
          <span className="inline-block h-2.5 w-4 bg-[#0F2A1D]" style={{ transform: 'skewX(-30.5deg)' }} />
          <span dir="ltr">01 / 05 · OTTS Groupe Brand System</span>
        </motion.div>

        <motion.h1
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...SPRINGS.hero, delay: 0.1 }}
          className="text-5xl font-bold leading-[1.22] text-[#0F2A1D]"
        >
          الشعار والهندسة
          <span className="mt-2 block text-3xl font-semibold text-[#1F5A3A]">درع الميلان 59.5°</span>
        </motion.h1>

        <motion.p
          initial={{ y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...SPRINGS.crisp, delay: 0.22 }}
          className="max-w-lg text-base leading-relaxed text-[#495950]"
        >
          الخيار الثالث المعتمد رسمياً لبرنامج <span dir="ltr" className="font-semibold text-[#0F2A1D]">ERP-OTTS</span>:
          طبقة خلفية مسطحة بلون <span dir="ltr" className="font-semibold">Canopy</span> تنزلق بزاوية <span dir="ltr" className="font-semibold">59.5°</span> خلف الدرع الأمامي <span dir="ltr" className="font-semibold">Forest Deep</span>، مع شريط دقة <span dir="ltr" className="font-semibold">Growth Lime</span> ورمز <span dir="ltr" className="font-semibold">ERP</span> هندسي.
        </motion.p>

        <motion.div
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...SPRINGS.crisp, delay: 0.34 }}
          className="flex flex-wrap gap-3 pt-2"
        >
          {[
            { k: 'زاوية الميلان', v: '59.5°' },
            { k: 'الخلفية الحركية', v: 'Rear Layer Parallax' },
            { k: 'الإصدار', v: BRAND.version },
          ].map((item) => (
            <div key={item.k} className="rounded-lg border border-[#0F2A1D]/12 bg-white px-4 py-2.5">
              <div className="text-[11px] font-medium text-[#495950]">{item.k}</div>
              <div dir="ltr" className="text-sm font-bold text-[#0F2A1D]">{item.v}</div>
            </div>
          ))}
        </motion.div>
      </div>

      {/* Animated hero logo stage (left) */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-4">
        <div className="relative grid h-[330px] w-[330px] place-items-center rounded-[42px] border border-[#0F2A1D]/12 bg-white/85 backdrop-blur-sm">
          {/* Optical hairline construction frame */}
          <span className="pointer-events-none absolute inset-6 rounded-2xl border border-dashed border-[#1F5A3A]/25" />
          <AnimatedErpOttsLogo className="h-60 w-60" playKey={playKey} />
        </div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55 }}
          dir="ltr"
          className="flex items-center gap-2 text-sm font-semibold text-[#0F2A1D]"
        >
          <span>{BRAND.productName}</span>
          <span className="text-[#1F5A3A]">·</span>
          <span className="text-[#495950]">by {BRAND.parentName}</span>
        </motion.div>
      </div>
    </div>
  );
}
