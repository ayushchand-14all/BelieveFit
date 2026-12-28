import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Camera } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { ExerciseBlueprintSvg } from '../components/exercise/ExerciseBlueprintSvg';
import { useBelieveFit } from '../context/BelieveFitContext';
import { PLANNED_EXERCISES, SUPPORTED_EXERCISES } from '../lib/exercise-analysis/exercises/registry';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { InteractiveButton } from '../components/ui/InteractiveButton';

const CATEGORIES = ['All', 'Lower Body', 'Upper Body', 'Core', 'Calisthenics'] as const;

export const WorkoutsPage: React.FC = () => {
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const navigate = useNavigate();
  const { openUnavailable } = useBelieveFit();

  const visibleExercises =
    filter === 'All'
      ? SUPPORTED_EXERCISES
      : SUPPORTED_EXERCISES.filter((ex) => ex.category === filter);

  return (
    <AppShell title="Workouts">
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Select an exercise to launch real-time camera analysis, inspect instructions, or review
            technique progress.
          </p>

          <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1 shrink-0">
            {CATEGORIES.map((cat) => {
              const active = filter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="workout-category-tab"
                      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-slate-800"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleExercises.map((ex) => (
            <SpotlightCard key={ex.id} as="article" className="group flex flex-col">
              <div className="flex h-full flex-col">
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#0a0f1c]">
                  {ex.imageUrl ? (
                    <img
                      src={ex.imageUrl}
                      alt={ex.imageAlt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                    />
                  ) : (
                    <div className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.04]">
                      <ExerciseBlueprintSvg exerciseId={ex.id} />
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ex.category}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {ex.recommendedSets} × {ex.recommendedTarget}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {ex.difficulty}
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white transition-colors group-hover:text-cyan-600 dark:group-hover:text-cyan-300">
                    {ex.name}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400 flex-1">
                    {ex.cameraGuidance}
                  </p>

                  <div className="mt-5 space-y-2">
                    <InteractiveButton
                      onClick={() => navigate(`/workouts/${ex.id}/analyze`)}
                      className="w-full py-2.5 text-sm"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      Start Analysis
                    </InteractiveButton>
                    <div className="grid grid-cols-2 gap-2">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => navigate(`/workouts/${ex.id}`)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-cyan-500/40 hover:bg-slate-50 dark:hover:bg-slate-800/60 whitespace-nowrap"
                      >
                        View Instructions
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => navigate(`/progress?exercise=${ex.id}`)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-cyan-500/40 hover:bg-slate-50 dark:hover:bg-slate-800/60 whitespace-nowrap"
                      >
                        View Progress
                      </motion.button>
                    </div>
                  </div>
                </div>
              </div>
            </SpotlightCard>
          ))}
        </div>

        {/* Planned Future Exercise Architecture */}
        <section className="border-t border-slate-200 dark:border-slate-800/80 pt-8">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Planned Analyzers
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            The analysis registry is structured so these movements can be added without modifying
            routes or the pose engine.
          </p>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {PLANNED_EXERCISES.map((item) => (
              <motion.button
                key={item.id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={() =>
                  openUnavailable({
                    title: `${item.name} — Planned`,
                    description: `${item.name} form analysis is queued in the modular exercise registry for a future release.`,
                    reason:
                      'BelieveFit only enables numerical form scoring after exercise-specific angle thresholds and confidence checks are implemented.',
                  })
                }
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] px-4 py-3 text-left transition-colors hover:border-cyan-500/40"
              >
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {item.category} · Planned
                </p>
              </motion.button>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
};
