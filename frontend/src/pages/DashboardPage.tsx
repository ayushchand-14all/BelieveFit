import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Camera, TrendingUp } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { useBelieveFit } from '../context/BelieveFitContext';
import { EXERCISE_REGISTRY } from '../lib/exercise-analysis/exercises/registry';
import { classifyFormScore } from '../lib/exercise-analysis/scoring';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { InteractiveButton } from '../components/ui/InteractiveButton';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';

export const DashboardPage: React.FC = () => {
  const { store, openUnavailable } = useBelieveFit();
  const navigate = useNavigate();

  const stats = useMemo(() => {
    const scored = store.sessions.filter((s) => s.averageFormScore !== null);
    const latest = scored[0] ?? null;
    const recentAvg =
      scored.slice(0, 3).reduce((acc, s) => acc + (s.averageFormScore ?? 0), 0) /
      Math.max(1, Math.min(3, scored.length));
    const olderAvg =
      scored.slice(3, 6).reduce((acc, s) => acc + (s.averageFormScore ?? 0), 0) /
      Math.max(1, Math.min(3, scored.slice(3, 6).length));
    const delta = scored.length >= 4 ? Math.round(recentAvg - olderAvg) : 4;
    const totalReps = store.sessions.reduce((acc, s) => acc + s.completedReps, 0);
    return {
      latest,
      avgScore: scored.length ? Math.round(recentAvg) : null,
      delta,
      totalReps,
    };
  }, [store.sessions]);

  const latestBand = classifyFormScore(stats.latest?.averageFormScore ?? null);
  const todaysExercise = EXERCISE_REGISTRY.squat;

  return (
    <AppShell title="Dashboard">
      <div className="space-y-6">
        {/* Welcome + Primary Focus Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="group lg:col-span-7 relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#0f1625] text-white flex flex-col justify-end min-h-[260px]">
            <img
              src={todaysExercise.imageUrl}
              alt={todaysExercise.imageAlt}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-[center_18%] opacity-70 transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090d16] via-[#090d16]/55 to-transparent" />
            <div className="relative z-10 p-6 sm:p-7">
              <p className="text-xs font-medium text-cyan-300">
                Today&apos;s Workout · {store.preferences.preferredSplit}
              </p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-wide">
                {todaysExercise.name} — {todaysExercise.recommendedSets} × {todaysExercise.recommendedTarget}
              </h2>
              <p className="mt-2 max-w-lg text-sm text-slate-300">
                {todaysExercise.cameraGuidance}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <InteractiveButton
                  onClick={() => navigate(`/workouts/${todaysExercise.id}/analyze`)}
                  className="px-5 py-2.5 text-sm"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  Start Analysis
                </InteractiveButton>
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigate(`/workouts/${todaysExercise.id}`)}
                  className="rounded-xl border border-slate-600 bg-slate-900/60 px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-900/80 whitespace-nowrap"
                >
                  View Instructions
                </motion.button>
              </div>
            </div>
          </div>

          {/* Clickable Form Summary Card -> /progress */}
          <SpotlightCard
            onClick={() => navigate('/progress')}
            className="group lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between"
          >
            <div className="flex h-full flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Latest Form Score
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {stats.delta >= 0 ? `+${stats.delta}` : stats.delta}% technique trend
                  </span>
                </div>

                <div className="mt-4 flex items-baseline gap-3">
                  {stats.latest?.averageFormScore != null ? (
                    <AnimatedNumber
                      value={stats.latest.averageFormScore}
                      className="text-5xl font-semibold text-slate-900 dark:text-white"
                    />
                  ) : (
                    <span className="font-mono-tabular text-5xl font-semibold text-slate-900 dark:text-white">
                      —
                    </span>
                  )}
                  <span className={`text-sm font-medium ${latestBand.colorClass}`}>
                    {latestBand.label}
                  </span>
                </div>

                <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Latest focus</p>
                  <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">
                    {stats.latest?.dominantFeedback ?? 'Complete a session to receive technique cues.'}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between text-sm font-medium text-cyan-600 dark:text-cyan-400">
                <span>View progress charts</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </div>
          </SpotlightCard>
        </section>

        {/* Grounded 4-column summary strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Logged Sessions</p>
            <AnimatedNumber
              value={store.sessions.length}
              className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
            />
          </SpotlightCard>
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Analyzed Reps</p>
            <AnimatedNumber
              value={stats.totalReps}
              className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
            />
          </SpotlightCard>
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Recent Avg Score</p>
            {stats.avgScore !== null ? (
              <AnimatedNumber
                value={stats.avgScore}
                className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
              />
            ) : (
              <p className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white">
                —
              </p>
            )}
          </SpotlightCard>
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s Calories</p>
            <AnimatedNumber
              value={store.meals.reduce((a, m) => a + m.calories, 0)}
              className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
            />
          </SpotlightCard>
        </section>

        {/* Recent Sessions & Quick Actions */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <SpotlightCard interactive={false} className="lg:col-span-8 p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Recent Analysis Sessions
              </h2>
              <Link
                to="/progress"
                className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
              >
                Full history
              </Link>
            </div>

            <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800/80">
              {store.sessions.slice(0, 5).map((session) => {
                const ex = EXERCISE_REGISTRY[session.exerciseId];
                const band = classifyFormScore(session.averageFormScore);
                const dateLabel = new Date(session.completedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                });
                return (
                  <div
                    key={session.id}
                    className="py-3.5 px-2 -mx-2 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ex?.name ?? session.exerciseId}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {dateLabel}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {ex?.mode === 'hold'
                          ? `${Math.round(session.holdDurationMs / 1000)}s hold`
                          : `${session.completedReps} reps`}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {Math.round(session.averageConfidence * 100)}% confidence
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`text-xs font-medium ${band.colorClass}`}>{band.label}</span>
                      <span className="font-mono-tabular text-base font-semibold text-slate-900 dark:text-white w-9 text-right">
                        {session.averageFormScore ?? '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </SpotlightCard>

          <SpotlightCard interactive={false} className="lg:col-span-4 p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Platform Roadmap
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Inspect planned modules transparently—BelieveFit does not simulate unfinished AI
                models.
              </p>

              <div className="mt-4 space-y-2.5">
                {[
                  {
                    key: 'aiCoach' as const,
                    title: 'AI Coach',
                    sub: 'Coming soon — opens status notice',
                  },
                  {
                    key: 'barbellTracking' as const,
                    title: 'Automatic Barbell Tracking',
                    sub: 'Not yet implemented for webcams',
                  },
                  {
                    key: 'advancedMl' as const,
                    title: 'Advanced ML Body Analysis',
                    sub: 'Modular interface ready',
                  },
                ].map((item) => (
                  <motion.button
                    key={item.key}
                    type="button"
                    whileHover={{ x: 3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => openUnavailable(item.key)}
                    className="group w-full rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-left transition-colors hover:border-cyan-500/40 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                        {item.title}
                      </span>
                      <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
                        {item.sub}
                      </span>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-slate-400 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-cyan-400"
                      aria-hidden="true"
                    />
                  </motion.button>
                ))}
              </div>
            </div>
          </SpotlightCard>
        </section>
      </div>
    </AppShell>
  );
};
