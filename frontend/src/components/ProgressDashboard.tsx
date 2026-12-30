import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CalendarCheck2, Flame, TrendingDown, TrendingUp, Trophy } from 'lucide-react';
import {
  EXERCISE_REGISTRY,
  SUPPORTED_EXERCISES,
} from '../lib/exercise-analysis/exercises/registry';
import {
  computeExerciseImprovement,
  computeYesterdayVsToday,
} from '../lib/analytics/workoutAnalytics';
import { getWorkoutHistory, type WorkoutSessionRecord } from '../services/workoutHistory';

export interface ProgressDashboardProps {
  initialExercise?: string;
  refreshToken?: number;
  /** Optional slot to render below the score graph (e.g. AI Coach Breakdown). */
  afterChartSlot?: (context: {
    selectedExercise: string;
    exerciseHistory: WorkoutSessionRecord[];
    allHistory: WorkoutSessionRecord[];
  }) => React.ReactNode;
}

interface ChartPoint {
  dateLabel: string;
  fullDate: string;
  accuracy_score: number;
  reps: number;
  topMistake: string;
  source: 'live' | 'upload';
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartPoint }>;
}

const DarkScoreTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-[#2b3957] bg-[#0f1625] px-3.5 py-2.5 text-xs text-slate-100 shadow-xl">
      <p className="font-medium text-slate-300">{point.fullDate}</p>
      <div className="mt-1.5 space-y-1">
        <p className="font-mono-tabular text-sm font-semibold text-[#4cc9f0]">
          Score: {point.accuracy_score}%
        </p>
        <p className="font-mono-tabular text-slate-300">
          Reps: {point.reps}
          <span className="mx-1.5 text-slate-500" aria-hidden="true">
            ·
          </span>
          <span className="capitalize">{point.source}</span>
        </p>
        <p className="max-w-[220px] text-[11px] text-amber-300">
          Top focus: {point.topMistake}
        </p>
      </div>
    </div>
  );
};

function getExerciseLabel(exerciseType: string): string {
  const key = exerciseType as keyof typeof EXERCISE_REGISTRY;
  return EXERCISE_REGISTRY[key]?.name ?? exerciseType;
}

/**
 * Displays Yesterday vs. Today activity, daily streak, recurring weekly mistake,
 * per-exercise improvement metrics, and a Recharts AreaChart of form accuracy over time.
 */
export const ProgressDashboard: React.FC<ProgressDashboardProps> = ({
  initialExercise = 'squat',
  refreshToken = 0,
  afterChartSlot,
}) => {
  const defaultExercise =
    initialExercise && initialExercise !== 'all' && initialExercise in EXERCISE_REGISTRY
      ? initialExercise
      : 'squat';

  const [selectedExercise, setSelectedExercise] = useState<string>(defaultExercise);
  const [history, setHistory] = useState<WorkoutSessionRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (initialExercise && initialExercise !== 'all' && initialExercise in EXERCISE_REGISTRY) {
      setSelectedExercise(initialExercise);
    }
  }, [initialExercise]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getWorkoutHistory()
      .then((records) => {
        if (active) {
          setHistory(records);
        }
      })
      .catch(() => {
        if (active) {
          setHistory([]);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [refreshToken]);

  const yesterdayToday = useMemo(() => computeYesterdayVsToday(history), [history]);

  const exerciseHistory = useMemo(
    () =>
      history
        .filter((w) => w.exercise_type === selectedExercise)
        .slice()
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()),
    [history, selectedExercise]
  );

  const improvement = useMemo(
    () => computeExerciseImprovement(history, selectedExercise),
    [history, selectedExercise]
  );

  const chartData: ChartPoint[] = useMemo(
    () =>
      exerciseHistory.map((item) => {
        const dt = new Date(item.created_at);
        const topErr =
          Array.isArray(item.error_breakdown) && item.error_breakdown.length > 0
            ? item.error_breakdown[0].issue
            : 'Clean form';
        return {
          dateLabel: dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          fullDate: dt.toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          accuracy_score: Math.round(item.accuracy_score),
          reps: item.reps,
          topMistake: topErr,
          source: item.source,
        };
      }),
    [exerciseHistory]
  );

  const cloudBacked = history.some((w) => w.synced_to_cloud);

  return (
    <div className="space-y-6" data-testid="progress-dashboard">
      {/* Yesterday vs. Today Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-cyan-600 dark:text-[#4cc9f0]">
              Daily Accountability
            </p>
            <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Yesterday vs. Today
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300 font-mono-tabular">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {yesterdayToday.streakDays} day{yesterdayToday.streakDays === 1 ? '' : 's'} streak
            </span>
            <span className="rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {cloudBacked ? 'Synced via Supabase' : 'Local history (Guest mode)'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Yesterday
            </p>
            {yesterdayToday.yesterdayExercises.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {yesterdayToday.yesterdayExercises.map((ex) => (
                  <span
                    key={ex}
                    className="rounded-lg bg-slate-200/80 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    {getExerciseLabel(ex)}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No workouts logged yesterday.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-wider text-cyan-700 dark:text-[#4cc9f0]">
                Today
              </p>
              <CalendarCheck2 className="h-4 w-4 text-cyan-600 dark:text-[#4cc9f0]" aria-hidden="true" />
            </div>
            {yesterdayToday.todayExercises.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {yesterdayToday.todayExercises.map((ex) => (
                  <span
                    key={ex}
                    className="rounded-lg bg-cyan-500/15 border border-cyan-500/25 px-2.5 py-1 text-xs font-medium text-cyan-800 dark:text-cyan-200"
                  >
                    {getExerciseLabel(ex)}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Complete a session today to keep your streak moving.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Top Mistake (7d)
              </p>
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            {yesterdayToday.topWeeklyMistake ? (
              <div className="mt-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {yesterdayToday.topWeeklyMistake.issue}
                </p>
                <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                  Flagged {yesterdayToday.topWeeklyMistake.count} time
                  {yesterdayToday.topWeeklyMistake.count === 1 ? '' : 's'} in the past 7 days
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No recurring form errors detected in the past 7 days.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Exercise Filter Tabs + Improvement Strip + AreaChart */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {getExerciseLabel(selectedExercise)} Accuracy Trend
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Track starting form vs. latest session and personal best over time.
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter progress graph by exercise"
            className="flex items-center gap-1.5 overflow-x-auto rounded-xl bg-slate-100 dark:bg-[#090d16] p-1 border border-slate-200/70 dark:border-slate-800"
          >
            {SUPPORTED_EXERCISES.map((ex) => {
              const active = selectedExercise === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedExercise(ex.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-cyan-500 text-slate-950 font-semibold shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {ex.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Improvement Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Starting Score</p>
            <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
              {improvement.startingScore !== null ? `${improvement.startingScore}%` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Latest Score</p>
            <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
              {improvement.latestScore !== null ? `${improvement.latestScore}%` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
            <p className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-[#6ee787]">
              <Trophy className="h-3 w-3" aria-hidden="true" />
              Personal Best
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-[#6ee787]">
              {improvement.personalBest !== null ? `${improvement.personalBest}%` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Net Improvement</p>
            {improvement.netImprovement !== null ? (
              <p
                className={`mt-1 inline-flex items-center gap-1 font-mono-tabular text-2xl font-semibold ${
                  improvement.netImprovement > 0
                    ? 'text-emerald-600 dark:text-[#6ee787]'
                    : improvement.netImprovement < 0
                      ? 'text-rose-600 dark:text-[#f87171]'
                      : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {improvement.netImprovement > 0 ? (
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                ) : improvement.netImprovement < 0 ? (
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                ) : null}
                {improvement.netImprovement > 0 ? '+' : ''}
                {improvement.netImprovement}%
              </p>
            ) : (
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                —
              </p>
            )}
          </div>
        </div>

        {/* Recharts AreaChart */}
        {loading ? (
          <div className="h-64 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
            Loading workout history…
          </div>
        ) : chartData.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-[#090d16]/50 p-10 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No {getExerciseLabel(selectedExercise).toLowerCase()} sessions saved yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Complete a live camera or uploaded video analysis to start plotting your form curve.
            </p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="bfScoreGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4cc9f0" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#4cc9f0" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip content={<DarkScoreTooltip />} />
                <Area
                  type="monotone"
                  dataKey="accuracy_score"
                  name="Accuracy Score"
                  stroke="#4cc9f0"
                  strokeWidth={2.5}
                  fill="url(#bfScoreGradient)"
                  dot={{ r: 4, fill: '#4cc9f0', stroke: '#090d16', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#6ee787', stroke: '#090d16', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {afterChartSlot?.({
        selectedExercise,
        exerciseHistory,
        allHistory: history,
      })}
    </div>
  );
};
