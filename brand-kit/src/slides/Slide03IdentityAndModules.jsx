import { motion } from 'motion/react';
import { DEFINITIONS, MODULES, TYPOGRAPHY, SPRINGS } from '../tokens';

export default function Slide03IdentityAndModules() {
  return (
    <div className="flex h-full w-full flex-col justify-between bg-[#F7F5EF] px-14 py-10 text-[#0F2A1D]">
      <div className="flex items-end justify-between border-b border-[#0F2A1D]/12 pb-4">
        <div>
          <span dir="ltr" className="text-xs font-bold text-[#1F5A3A]">03 / 05 · Identity, Fonts &amp; Modules</span>
          <h2 className="mt-1 text-4xl font-bold text-[#0F2A1D]">التعريفات، الخطوط الرسمية والبرامج</h2>
        </div>
        <div className="flex gap-2">
          {DEFINITIONS.map((d) => (
            <div key={d.term} className="rounded-lg border border-[#0F2A1D]/12 bg-white px-3 py-1.5 text-center">
              <div className="text-[10px] text-[#495950]">{d.term}</div>
              <div dir={d.ltr ? 'ltr' : 'rtl'} className="text-xs font-bold text-[#0F2A1D]">{d.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Typography upgrade showcase (Rubik + Archivo replacing Thmanyah) */}
      <div className="grid grid-cols-2 gap-4 py-4">
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={SPRINGS.crisp}
          className="rounded-xl border border-[#0F2A1D]/14 bg-[#0F2A1D] p-5 text-[#F7F5EF]"
        >
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-[#B6E04A]">الخط العربي الرسمي الجديد (بديل ثمانية)</span>
            <span dir="ltr" className="opacity-70">{TYPOGRAPHY.arabic.weights}</span>
          </div>
          <div className="mt-2 text-2xl font-bold" style={{ fontFamily: 'Rubik, sans-serif' }}>
            {TYPOGRAPHY.arabic.family} — {TYPOGRAPHY.arabic.sampleTitle}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#EFE8DA]/80">
            {TYPOGRAPHY.arabic.sampleBody}
          </p>
        </motion.div>

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...SPRINGS.crisp, delay: 0.08 }}
          className="rounded-xl border border-[#0F2A1D]/14 bg-white p-5 text-[#0F2A1D]"
          dir="ltr"
        >
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-[#1F5A3A]">Latin &amp; Tabular Numerals</span>
            <span className="text-[#495950]">{TYPOGRAPHY.latin.weights}</span>
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums tracking-tight" style={{ fontFamily: 'Archivo, sans-serif' }}>
            {TYPOGRAPHY.latin.sampleTitle}
          </div>
          <p className="mt-1.5 text-xs text-[#495950]">
            {TYPOGRAPHY.latin.sampleBody}
          </p>
        </motion.div>
      </div>

      {/* 5 Core ERP Modules */}
      <div>
        <div className="mb-2.5 text-xs font-bold text-[#1F5A3A]">البرامج والوحدات الأساسية داخل ERP-OTTS</div>
        <div className="grid grid-cols-5 gap-3">
          {MODULES.map((m, i) => (
            <motion.div
              key={m.id}
              initial={{ y: 22, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ ...SPRINGS.crisp, delay: 0.16 + i * 0.06 }}
              className="flex flex-col justify-between rounded-xl border border-[#0F2A1D]/14 bg-white p-3.5"
            >
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span dir="ltr" className="font-mono text-xs font-bold text-[#1F5A3A]">0{i + 1}</span>
                  <span dir="ltr" className="rounded bg-[#EFE8DA] px-1.5 py-0.5 text-[10px] font-bold text-[#0F2A1D]">{m.stat}</span>
                </div>
                <h3 className="text-sm font-bold text-[#0F2A1D]">{m.title}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#495950]">{m.desc}</p>
              </div>
              <div className="mt-3 h-1 w-10 bg-[#1F5A3A]" style={{ transform: 'skewX(-30.5deg)' }} />
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
