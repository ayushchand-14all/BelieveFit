import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, X } from 'lucide-react';
import { useBelieveFit } from '../../context/BelieveFitContext';

export const FeatureUnavailableModal: React.FC = () => {
  const { unavailableFeature, closeUnavailable } = useBelieveFit();

  useEffect(() => {
    if (!unavailableFeature) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeUnavailable();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unavailableFeature, closeUnavailable]);

  return (
    <AnimatePresence>
      {unavailableFeature && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="feature-unavailable-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={closeUnavailable}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-2xl border border-slate-300/60 bg-white p-6 shadow-2xl dark:border-slate-700/70 dark:bg-[#11192b]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                  <Info className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2
                  id="feature-unavailable-title"
                  className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-slate-100"
                >
                  {unavailableFeature.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeUnavailable}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {unavailableFeature.description}
            </p>
            <div className="mt-4 rounded-xl bg-slate-100 p-3.5 text-xs leading-relaxed text-slate-600 dark:bg-slate-900/70 dark:text-slate-400">
              {unavailableFeature.reason}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={closeUnavailable}
                className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
              >
                Understood
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
