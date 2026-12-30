import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DISCIPLINES } from '../../data/disciplines';

interface DisciplineSliderProps {
  searchQuery?: string;
  isDark?: boolean;
}

const AUTO_ADVANCE_MS = 10_000;
const VISIBLE_RADIUS = 3;

function mod(value: number, length: number): number {
  return ((value % length) + length) % length;
}

export const DisciplineSlider: React.FC<DisciplineSliderProps> = ({
  searchQuery = '',
  isDark = true,
}) => {
  // Start at 1 (Powerlifting) so the initial desktop view matches the reference mockup.
  const [step, setStep] = useState(1);
  const [containerWidth, setContainerWidth] = useState(1280);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const count = DISCIPLINES.length;
  const activeIndex = mod(step, count);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Auto-advance left-to-right every 10 seconds; resets cleanly on manual navigation or search jumps.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setStep((prev) => prev + 1);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [step]);

  // Jump to the nearest matching discipline when the top-bar search matches a title, badge, or keyword.
  useEffect(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) return;

    const matchIndex = DISCIPLINES.findIndex(
      (item) =>
        item.title.toLowerCase().includes(normalized) ||
        item.badge.toLowerCase().includes(normalized) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(normalized))
    );

    if (matchIndex === -1) return;

    setStep((prev) => {
      const current = mod(prev, count);
      if (current === matchIndex) return prev;
      let delta = matchIndex - current;
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      return prev + delta;
    });
  }, [searchQuery, count]);

  const { cardWidth, cardHeight, stride } = useMemo(() => {
    if (containerWidth < 640) {
      const width = Math.min(272, Math.max(216, containerWidth - 78));
      const height = Math.round(width * 0.75);
      return { cardWidth: width, cardHeight: height, stride: width + 18 };
    }
    if (containerWidth < 1024) {
      const width = 264;
      const height = 198;
      return { cardWidth: width, cardHeight: height, stride: width + 24 };
    }
    const width = Math.min(312, Math.max(252, Math.floor((containerWidth - 120) / 4)));
    const height = Math.round(width * 0.76);
    return { cardWidth: width, cardHeight: height, stride: width + 28 };
  }, [containerWidth]);

  const trackHeight = Math.round(cardHeight * 1.07 + 44);
  const virtualIndices = useMemo(
    () => Array.from({ length: VISIBLE_RADIUS * 2 + 1 }, (_, i) => step - VISIBLE_RADIUS + i),
    [step]
  );

  const fadeMaskClass = isDark
    ? 'from-[#080505] via-[#080505]/70 to-transparent'
    : 'from-[#faf4f0] via-[#faf4f0]/75 to-transparent';

  return (
    <div className="relative w-full select-none" role="region" aria-roledescription="carousel" aria-label="Fitness disciplines">
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden"
        style={{ height: trackHeight }}
      >
        {/* Soft ambient edge masks */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 z-30 w-10 sm:w-20 bg-gradient-to-r ${fadeMaskClass}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 z-30 w-10 sm:w-20 bg-gradient-to-l ${fadeMaskClass}`}
        />

        {/* Previous / Next Controls */}
        <button
          type="button"
          onClick={() => setStep((prev) => prev - 1)}
          aria-label="Previous discipline"
          className={`absolute left-2 sm:left-4 top-1/2 z-40 -translate-y-1/2 inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border transition-all backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${
            isDark
              ? 'border-white/15 bg-black/55 text-white/85 hover:border-orange-400/60 hover:bg-black/80 hover:text-white'
              : 'border-stone-900/15 bg-white/75 text-stone-800 hover:border-orange-500/60 hover:bg-white'
          }`}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setStep((prev) => prev + 1)}
          aria-label="Next discipline"
          className={`absolute right-2 sm:right-4 top-1/2 z-40 -translate-y-1/2 inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border transition-all backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${
            isDark
              ? 'border-white/15 bg-black/55 text-white/85 hover:border-orange-400/60 hover:bg-black/80 hover:text-white'
              : 'border-stone-900/15 bg-white/75 text-stone-800 hover:border-orange-500/60 hover:bg-white'
          }`}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Horizontal virtual track */}
        <div className="relative h-full w-full flex items-center justify-center">
          {virtualIndices.map((virtualIndex) => {
            const offset = virtualIndex - step;
            const absOffset = Math.abs(offset);
            const discipline = DISCIPLINES[mod(virtualIndex, count)];
            const isCenter = offset === 0;
            const scale = isCenter ? 1.07 : absOffset === 1 ? 0.9 : absOffset === 2 ? 0.82 : 0.72;
            const opacity = isCenter ? 1 : absOffset === 1 ? 0.88 : absOffset === 2 ? 0.62 : 0;
            const zIndex = isCenter ? 20 : absOffset === 1 ? 12 : absOffset === 2 ? 6 : 1;

            return (
              <motion.button
                key={virtualIndex}
                type="button"
                aria-label={`${discipline.title} — ${discipline.badge}`}
                aria-current={isCenter ? 'true' : undefined}
                tabIndex={absOffset <= 2 ? 0 : -1}
                onClick={() => {
                  if (!isCenter) {
                    setStep((prev) => prev + offset);
                  }
                }}
                initial={false}
                animate={{
                  x: offset * stride,
                  scale,
                  opacity,
                }}
                transition={{
                  type: 'spring',
                  stiffness: 220,
                  damping: 28,
                  mass: 0.9,
                }}
                style={{
                  width: cardWidth,
                  height: cardHeight,
                  zIndex,
                }}
                className={`group absolute rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400 ${
                  absOffset >= 3 ? 'pointer-events-none' : 'cursor-pointer'
                } ${
                  isCenter
                    ? 'bf-flame-card-ring p-[2.5px]'
                    : isDark
                      ? 'border border-white/15 p-0 hover:border-orange-400/45 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.85)]'
                      : 'border border-stone-900/15 p-0 hover:border-orange-500/45 shadow-[0_14px_30px_-16px_rgba(28,25,23,0.35)]'
                }`}
              >
                <div
                  className={`relative h-full w-full overflow-hidden bg-[#120a08] ${
                    isCenter ? 'rounded-[14px]' : 'rounded-2xl'
                  }`}
                >
                  <img
                    src={discipline.imageUrl}
                    alt={discipline.imageAlt}
                    loading="eager"
                    decoding="async"
                    className={`h-full w-full object-cover object-center transition-transform duration-700 ease-out ${
                      isCenter ? 'scale-[1.02]' : 'group-hover:scale-[1.04]'
                    }`}
                  />

                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 bg-gradient-to-t ${
                      isCenter
                        ? 'from-black/88 via-black/22 to-transparent'
                        : 'from-black/80 via-black/18 to-transparent'
                    }`}
                  />

                  <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-3 pb-3.5 sm:pb-4 text-center">
                    <span
                      className={`font-display font-bold uppercase tracking-[0.06em] text-white leading-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] ${
                        isCenter ? 'text-2xl sm:text-[1.65rem]' : 'text-lg sm:text-xl'
                      }`}
                    >
                      {discipline.title}
                    </span>

                    {isCenter && (
                      <span className="mt-1.5 inline-flex items-center rounded-full border border-orange-500/50 bg-[#1a0f09]/85 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-300 shadow-[0_0_16px_rgba(249,115,22,0.28)]">
                        {discipline.badge}
                      </span>
                    )}
                  </div>

                  {isCenter && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10 overflow-hidden"
                    >
                      <div
                        key={`progress-${step}`}
                        className="h-full w-full bg-gradient-to-r from-[#ff3b30] via-[#ff7a18] to-[#fbbf24] animate-bf-card-progress"
                      />
                    </div>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Indicator dots */}
      <div className="mt-1.5 flex items-center justify-center gap-2" role="tablist" aria-label="Choose discipline">
        {DISCIPLINES.map((discipline, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={discipline.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`View ${discipline.title}`}
              onClick={() => {
                if (idx === activeIndex) return;
                let delta = idx - activeIndex;
                if (delta > count / 2) delta -= count;
                if (delta < -count / 2) delta += count;
                setStep((prev) => prev + delta);
              }}
              className={`h-1.5 rounded-full transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${
                isActive
                  ? 'w-7 bg-gradient-to-r from-[#ff3b30] via-[#ff7a18] to-[#fbbf24] shadow-[0_0_10px_rgba(255,110,36,0.65)]'
                  : isDark
                    ? 'w-1.5 bg-white/25 hover:bg-white/50'
                    : 'w-1.5 bg-stone-900/25 hover:bg-stone-900/50'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};
