import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SLIDES_META } from './tokens';
import Slide01Logo from './slides/Slide01Logo';
import Slide02Colors from './slides/Slide02Colors';
import Slide03IdentityAndModules from './slides/Slide03IdentityAndModules';
import Slide04SidebarAndIcons from './slides/Slide04SidebarAndIcons';
import Slide05MotionAndHero from './slides/Slide05MotionAndHero';

const SLIDES = [
  Slide01Logo,
  Slide02Colors,
  Slide03IdentityAndModules,
  Slide04SidebarAndIcons,
  Slide05MotionAndHero,
];

export default function App() {
  const [index, setIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [playKey, setPlayKey] = useState(0);

  const goTo = (nextIdx) => {
    const safe = ((nextIdx % SLIDES.length) + SLIDES.length) % SLIDES.length;
    setIndex(safe);
    setPlayKey((k) => k + 1);
  };

  useEffect(() => {
    if (!autoPlay) return undefined;
    const ms = (SLIDES_META[index]?.durationSec || 5) * 1000;
    const timer = setTimeout(() => goTo(index + 1), ms);
    return () => clearTimeout(timer);
  }, [index, autoPlay]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') goTo(index + 1);
      else if (e.key === 'ArrowRight') goTo(index - 1);
      else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlay((p) => !p);
      } else if (e.key.toLowerCase() === 'r') {
        setPlayKey((k) => k + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index]);

  const ActiveSlide = SLIDES[index];

  return (
    <div dir="rtl" className="flex min-h-screen flex-col items-center justify-center bg-[#060D09] p-4 text-[#F7F5EF]">
      {/* 16:9 Broadcast / Hero Video Stage */}
      <div className="relative aspect-video w-full max-w-[1280px] overflow-hidden rounded-2xl border border-[#EFE8DA]/14 bg-[#F7F5EF]">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${index}-${playKey}`}
            initial={{ opacity: 0, x: -32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 32 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="h-full w-full"
          >
            <ActiveSlide playKey={playKey} />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Minimal Playback & Slide Controls */}
      <div className="mt-4 flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE8DA]/12 bg-[#0F2A1D] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {SLIDES_META.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => goTo(i)}
              className={`rounded-full px-3 py-1.5 font-semibold transition ${
                i === index
                  ? 'bg-[#B6E04A] text-[#0F2A1D]'
                  : 'text-[#EFE8DA]/80 hover:bg-[#1F5A3A]/60'
              }`}
            >
              {`0${s.id} · ${s.label}`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlayKey((k) => k + 1)}
            className="rounded-lg border border-[#EFE8DA]/20 px-3 py-1.5 font-semibold text-[#EFE8DA] hover:bg-[#1F5A3A]/50"
          >
            إعادة الحركة
          </button>
          <button
            type="button"
            onClick={() => setAutoPlay((p) => !p)}
            className="rounded-lg bg-[#1F5A3A] px-3 py-1.5 font-semibold text-white hover:bg-[#2D7C52]"
          >
            {autoPlay ? 'إيقاف العرض التلقائي' : 'تشغيل العرض التلقائي'}
          </button>
        </div>
      </div>
    </div>
  );
}
