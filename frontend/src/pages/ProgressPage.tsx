import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/layout/AppShell';
import { ProgressDashboard } from '../components/ProgressDashboard';
import { AICoachCard } from '../components/AICoachCard';
import { useBelieveFit } from '../context/BelieveFitContext';
import { EXERCISE_REGISTRY, SUPPORTED_EXERCISES } from '../lib/exercise-analysis/exercises/registry';
import { classifyFormScore } from '../lib/exercise-analysis/scoring';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';

type RangeKey = '7d' | '30d' | '90d' | 'all';

const RANGES: Array<{ key: RangeKey; label: string }> = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All time' },
];

export const ProgressPage: React.FC = () => {
  const { store } = useBelieveFit();
  const [searchParams, setSearchParams] = useSearchParams();
  const [range, setRange] = useState<RangeKey>('90d');
  const exerciseFilter = searchParams.get('exercise') ?? 'all';

  const filtered = useMemo(() => {
    const now = Date.now();
    const maxAgeMs =
      range === '7d'
        ? 7 * 86400000
        : range === '30d'
          ? 30 * 86400000
          : range === '90d'
            ? 90 * 86400000
            : Infinity;

    return store.sessions
      .filter((s) => {
        if (exerciseFilter !== 'all' && s.exerciseId !== exerciseFilter) return false;
        const t = new Date(s.completedAt).getTime();
        return now - t <= maxAgeMs;
      })
      .slice()
      .reverse();
  }, [store.sessions, range, exerciseFilter]);

  const chartData = useMemo(
    () =>
      filtered.map((s) => ({
        date: new Date(s.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        avgScore: s.averageFormScore ?? 0,
        bestScore: s.bestRepScore ?? s.averageFormScore ?? 0,
        reps: s.completedReps,
        exercise: EXERCISE_REGISTRY[s.exerciseId]?.name ?? s.exerciseId,
      })),
    [filtered]
  );

  const summary = useMemo(() => {
    const scored = filtered.filter((s) => s.averageFormScore !== null);
    const avgForm =
      scored.length > 0
        ? Math.round(scored.reduce((a, s) => a + (s.averageFormScore ?? 0), 0) / scored.length)
        : null;
    const bestForm =
      scored.length > 0 ? Math.max(...scored.map((s) => s.bestRepScore ?? s.averageFormScore ?? 0)) : null;
    const totalReps = filtered.reduce((a, s) => a + s.completedReps, 0);
    return { avgForm, bestForm, totalReps, count: filtered.length };
  }, [filtered]);

  return (
    <AppShell title="Progress">
      <div className="space-y-6">
        <ProgressDashboard
          initialExercise={exerciseFilter}
          afterChartSlot={({ selectedExercise, exerciseHistory }) => {
            const label =
              EXERCISE_REGISTRY[selectedExercise as keyof typeof EXERCISE_REGISTRY]?.name ??
              selectedExercise;
            return (
              <AICoachCard
                id="ai-coach"
                exerciseType={selectedExercise}
                exerciseName={label}
                recentWorkouts={exerciseHistory}
              />
            );
          }}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="exercise-filter" className="sr-only">
              Filter by exercise
            </label>
            <select
              id="exercise-filter"
              value={exerciseFilter}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'all') {
                  searchParams.delete('exercise');
                  setSearchParams(searchParams);
                } else {
                  setSearchParams({ exercise: val });
                }
              }}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1625] px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All exercises</option>
              {SUPPORTED_EXERCISES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1">
            {RANGES.map((r) => {
              const active = range === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setRange(r.key)}
                  className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="progress-range-tab"
                      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-slate-800"
                    />
                  )}
                  <span className="relative z-10">{r.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Metrics row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Sessions</p>
            <AnimatedNumber
              value={summary.count}
              className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
            />
          </SpotlightCard>
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Reps</p>
            <AnimatedNumber
              value={summary.totalReps}
              className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
            />
          </SpotlightCard>
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Average Form</p>
            {summary.avgForm !== null ? (
              <AnimatedNumber
                value={summary.avgForm}
                className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
              />
            ) : (
              <p className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white">
                —
              </p>
            )}
          </SpotlightCard>
          <SpotlightCard className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Best Rep Score</p>
            {summary.bestForm !== null ? (
              <AnimatedNumber
                value={summary.bestForm}
                className="mt-2 block text-3xl font-semibold text-slate-900 dark:text-white"
              />
            ) : (
              <p className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white">
                —
              </p>
            )}
          </SpotlightCard>
        </div>

        {/* Charts */}
        {chartData.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No sessions match the selected timeframe and exercise filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Average & Best Form Score
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis domain={[50, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f1625',
                        border: '1px solid #2b3957',
                        borderRadius: '10px',
                        color: '#f1f5f9',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgScore"
                      name="Average Form"
                      stroke="#4cc9f0"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#4cc9f0' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="bestScore"
                      name="Best Score"
                      stroke="#a78bfa"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={{ r: 3, fill: '#a78bfa' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Reps Completed per Session
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f1625',
                        border: '1px solid #2b3957',
                        borderRadius: '10px',
                        color: '#f1f5f9',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="reps" name="Reps" fill="#6ee787" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        )}

        {/* Session Log Table */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Session History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Exercise</th>
                  <th className="px-6 py-3 font-medium text-right">Volume</th>
                  <th className="px-6 py-3 font-medium text-right">Confidence</th>
                  <th className="px-6 py-3 font-medium text-right">Form Score</th>
                  <th className="px-6 py-3 font-medium">Main Focus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {filtered
                  .slice()
                  .reverse()
                  .map((s) => {
                    const ex = EXERCISE_REGISTRY[s.exerciseId];
                    const band = classifyFormScore(s.averageFormScore);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="px-6 py-3.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {new Date(s.completedAt).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {ex?.name ?? s.exerciseId}
                        </td>
                        <td className="px-6 py-3.5 text-right font-mono-tabular text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {ex?.mode === 'hold'
                            ? `${Math.round(s.holdDurationMs / 1000)}s hold`
                            : `${s.completedReps} reps`}
                        </td>
                        <td className="px-6 py-3.5 text-right font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {Math.round(s.averageConfidence * 100)}%
                        </td>
                        <td className={`px-6 py-3.5 text-right font-mono-tabular text-sm font-semibold whitespace-nowrap ${band.colorClass}`}>
                          {s.averageFormScore ?? '—'}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">
                          {s.dominantFeedback}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
};
