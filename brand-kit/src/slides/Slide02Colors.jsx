import { motion } from 'motion/react';
import { COLORS, SURFACES, SPRINGS } from '../tokens';

export default function Slide02Colors() {
  return (
    <div className="flex h-full w-full flex-col justify-between bg-[#F7F5EF] px-14 py-10 text-[#0F2A1D]">
      <div className="flex items-end justify-between border-b border-[#0F2A1D]/12 pb-5">
        <div>
          <span dir="ltr" className="text-xs font-bold text-[#1F5A3A]">02 / 05 · Color Architecture</span>
          <h2 className="mt-1 text-4xl font-bold text-[#0F2A1D]">الألوان والأسطح الرسمية</h2>
        </div>
        <p className="max-w-sm text-left text-xs leading-relaxed text-[#495950]">
          نسبة <span dir="ltr" className="font-bold text-[#0F2A1D]">Growth Lime #B6E04A</span> لا تتجاوز <span dir="ltr" className="font-bold">3%</span> وتُستخدم حصراً فوق الخلفيات الداكنة أو خلف نص داكن <span dir="ltr">#0F2A1D</span>.
        </p>
      </div>

      {/* 6 animated color swatches */}
      <div className="grid grid-cols-6 gap-3.5 py-6">
        {COLORS.map((c, idx) => (
          <motion.div
            key={c.hex}
            initial={{ y: 26, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ ...SPRINGS.crisp, delay: idx * 0.06 }}
            className="flex flex-col overflow-hidden rounded-xl border border-[#0F2A1D]/14 bg-white"
          >
            <div
              className={`relative flex h-36 flex-col justify-between p-3.5 ${c.border ? 'border-b border-[#0F2A1D]/10' : ''}`}
              style={{ backgroundColor: c.hex, color: c.ink }}
            >
              <span dir="ltr" className="text-[11px] font-bold opacity-85">{c.usage}</span>
              <span dir="ltr" className="font-mono text-sm font-bold">{c.hex}</span>
            </div>
            <div className="flex flex-1 flex-col justify-between gap-2 p-3">
              <div>
                <div dir="ltr" className="text-right text-sm font-bold text-[#0F2A1D]">{c.name}</div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#495950]">{c.roleAr}</p>
              </div>
              <div className="flex items-center justify-between border-t border-[#0F2A1D]/10 pt-2 text-[10px] font-bold">
                <span className={c.strict ? 'rounded bg-[#0F2A1D] px-1.5 py-0.5 text-[#B6E04A]' : 'text-[#1F5A3A]'}>
                  {c.ratioNote}
                </span>
                <span dir="ltr" className="text-[#495950]">{c.wcag}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Light vs Dark OLED Surface Stacks */}
      <div className="grid grid-cols-2 gap-4">
        <motion.div
          initial={{ x: 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ ...SPRINGS.crisp, delay: 0.36 }}
          className="rounded-xl border border-[#0F2A1D]/14 bg-white p-4"
        >
          <div className="mb-3 flex items-center justify-between text-xs font-bold text-[#0F2A1D]">
            <span>الأسطح الفاتحة (Mist Mode)</span>
            <span dir="ltr" className="text-[#1F5A3A]">Light UI</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SURFACES.light.map((s) => (
              <div key={s.hex} className="rounded-lg border border-[#0F2A1D]/12 p-3" style={{ background: s.hex, color: s.text }}>
                <div dir="ltr" className="text-[10px] font-semibold opacity-75">{s.label}</div>
                <div dir="ltr" className="font-mono text-xs font-bold">{s.hex}</div>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ x: -24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ ...SPRINGS.crisp, delay: 0.42 }}
          className="rounded-xl border border-[#0F2A1D]/14 bg-[#060D09] p-4 text-[#F2F0E8]"
        >
          <div className="mb-3 flex items-center justify-between text-xs font-bold">
            <span>الأسطح الداكنة (OLED Dark)</span>
            <span dir="ltr" className="text-[#B6E04A]">Dark UI</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SURFACES.dark.map((s) => (
              <div key={s.hex} className="rounded-lg border border-[#EFE8DA]/15 p-3" style={{ background: s.hex, color: s.text }}>
                <div dir="ltr" className="text-[10px] font-semibold opacity-75">{s.label}</div>
                <div dir="ltr" className="font-mono text-xs font-bold">{s.hex}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
