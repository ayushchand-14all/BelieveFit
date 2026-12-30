import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { createShuffledQueue, FITNESS_QUOTES } from '../../data/quotes';

interface RotatingQuoteProps {
  isDark?: boolean;
}

const QUOTE_INTERVAL_MS = 10_000;

const MOTION_PRESETS = [
  {
    initial: { opacity: 0, scale: 0.94 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 1.03 },
  },
  {
    initial: { opacity: 0, y: -14 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 12 },
  },
  {
    initial: { opacity: 0, x: -20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: 20 },
  },
] as const;

interface QuoteState {
  queue: number[];
  cursor: number;
  quoteIndex: number;
  tick: number;
}

export const RotatingQuote: React.FC<RotatingQuoteProps> = ({ isDark = true }) => {
  const [state, setState] = useState<QuoteState>(() => {
    const queue = createShuffledQueue(FITNESS_QUOTES.length);
    return {
      queue,
      cursor: 0,
      quoteIndex: queue[0],
      tick: 0,
    };
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((prev) => {
        const nextCursor = prev.cursor + 1;
        if (nextCursor >= prev.queue.length) {
          const reshuffled = createShuffledQueue(FITNESS_QUOTES.length, prev.quoteIndex);
          return {
            queue: reshuffled,
            cursor: 0,
            quoteIndex: reshuffled[0],
            tick: prev.tick + 1,
          };
        }
        return {
          ...prev,
          cursor: nextCursor,
          quoteIndex: prev.queue[nextCursor],
          tick: prev.tick + 1,
        };
      });
    }, QUOTE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  const quote = FITNESS_QUOTES[state.quoteIndex];
  const preset = MOTION_PRESETS[state.tick % MOTION_PRESETS.length];

  return (
    <div
      className="flex min-h-[3.5rem] sm:min-h-[4rem] w-full items-center justify-center px-4"
      aria-live="polite"
    >
      <AnimatePresence mode="wait">
        <motion.blockquote
          key={state.tick}
          initial={preset.initial}
          animate={preset.animate}
          exit={preset.exit}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className={`max-w-2xl text-center text-xs sm:text-[13px] md:text-sm font-medium uppercase leading-relaxed tracking-[0.09em] ${
            isDark ? 'text-slate-100/90' : 'text-stone-800'
          }`}
        >
          “{quote.toUpperCase()}”
        </motion.blockquote>
      </AnimatePresence>
    </div>
  );
};
