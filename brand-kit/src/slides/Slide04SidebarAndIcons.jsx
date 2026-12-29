import { motion } from 'motion/react';
import { AnimatedErpOttsLogo, SOLID_ICONS } from '../components/BrandMarks';
import { SPRINGS } from '../tokens';

export default function Slide04SidebarAndIcons({ playKey }) {
  return (
    <div className="flex h-full w-full items-center justify-between gap-8 bg-[#09130E] px-14 py-10 text-[#F7F5EF]">
      {/* Right: Interactive Floating Mini Rail preview */}
      <motion.div
        initial={{ x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={SPRINGS.hero}
        className="flex items-center gap-4"
      >
        <div className="flex w-[74px] flex-col items-center gap-3 rounded-[24px] border border-[#EFE8DA]/15 bg-[#12241C]/90 py-4 backdrop-blur-md">
          <AnimatedErpOttsLogo className="h-12 w-12" playKey={playKey} />
          <div className="h-px w-8 bg-[#EFE8DA]/15" />
          {SOLID_ICONS.slice(0, 6).map((ic, idx) => (
            <motion.div
              key={ic.id}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...SPRINGS.micro, delay: 0.2 + idx * 0.05 }}
              className={`grid h-11 w-11 place-items-center rounded-xl ${
                idx === 0 ? 'bg-[#B6E04A] text-[#0F2A1D]' : 'text-[#A9BBB0]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <path d={ic.d} />
              </svg>
            </motion.div>
          ))}
        </div>

        {/* Expanded compact sidebar companion */}
        <div className="w-[220px] rounded-[20px] border border-[#EFE8DA]/12 bg-[#12241C] p-4">
          <div className="mb-4 flex items-center gap-3 border-b border-[#EFE8DA]/10 pb-3">
            <AnimatedErpOttsLogo className="h-10 w-10" playKey={playKey} />
            <div>
              <div dir="ltr" className="text-right text-sm font-bold text-[#F7F5EF]">ERP-OTTS</div>
              <div className="text-[11px] text-[#A9BBB0]">نظام محلي أوفلاين</div>
            </div>
          </div>
          <div className="space-y-1.5">
            {SOLID_ICONS.slice(0, 5).map((ic, idx) => (
              <div
                key={ic.id}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium ${
                  idx === 0 ? 'bg-[#2D7C52] text-white' : 'text-[#A9BBB0]'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="currentColor">
                  <path d={ic.d} />
                </svg>
                <span>{ic.label}</span>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Left: Solid Icon Grid & Spec */}
      <div className="flex-1 space-y-5">
        <div>
          <span dir="ltr" className="text-xs font-bold text-[#B6E04A]">04 / 05 · Sidebar &amp; Solid Iconography</span>
          <h2 className="mt-1 text-4xl font-bold leading-tight">الشريط الجانبي والأيقونات الصلبة</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#A9BBB0]">
            أيقونات هندسية ممتلئة بالكامل (<span dir="ltr">Zero-Stroke Solid 24×24</span>) تنسجم مع ثقل شعار درع الميلان، وتدعم الوضع المصغّر العائم (<span dir="ltr">Floating Mini Rail</span>) والقائمة الموسّعة.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-3">
          {SOLID_ICONS.map((ic, i) => (
            <motion.div
              key={ic.id}
              initial={{ y: 18, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ ...SPRINGS.crisp, delay: 0.14 + i * 0.045 }}
              className="flex flex-col items-center gap-2 rounded-xl border border-[#EFE8DA]/12 bg-[#12241C] p-3.5"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7 text-[#F7F5EF]" fill="currentColor">
                <path d={ic.d} />
              </svg>
              <span className="text-[11px] font-medium text-[#A9BBB0]">{ic.label}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
