import React, { useCallback, useEffect, useState } from 'react';
import {
  Dumbbell,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  MessageSquareHeart,
} from 'lucide-react';
import {
  buildCoachRequestPayload,
  fetchAICoachFeedback,
  type CoachFeedbackResponse,
} from '../services/aiCoach';
import { getWorkoutHistory, type WorkoutErrorEntry, type WorkoutSessionRecord } from '../services/workoutHistory';
import { getPersonalBest, type PersonalBestRecord } from '../services/personalBests';

export interface AICoachCardProps {
  id?: string;
  exerciseType: string;
  exerciseName: string;
  todayScore?: number | null;
  todayReps?: number;
  todayErrors?: WorkoutErrorEntry[];
  todayAngles?: Record<string, number>;
  recentWorkouts?: readonly WorkoutSessionRecord[];
  personalBest?: PersonalBestRecord | null;
  autoFetch?: boolean;
}

/**
 * Displays a personalized 4-part Gemini coaching breakdown comparing today's
 * workout against the athlete's last 5 workouts and Personal Best.
 */
export const AICoachCard: React.FC<AICoachCardProps> = ({
  id,
  exerciseType,
  exerciseName,
  todayScore,
  todayReps,
  todayErrors,
  todayAngles,
  recentWorkouts,
  personalBest,
  autoFetch = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<CoachFeedbackResponse | null>(null);

  const loadBreakdown = useCallback(async () => {
    setLoading(true);
    try {
      const [history, pb] = await Promise.all([
        recentWorkouts ? Promise.resolve(recentWorkouts) : getWorkoutHistory(exerciseType),
        personalBest !== undefined ? Promise.resolve(personalBest) : getPersonalBest(exerciseType),
      ]);

      const exerciseHistory = history.filter((w) => w.exercise_type === exerciseType);
      const latestSession = exerciseHistory[exerciseHistory.length - 1];

      const resolvedScore =
        todayScore !== undefined && todayScore !== null
          ? todayScore
          : (latestSession?.accuracy_score ?? 0);
      const resolvedReps =
        todayReps !== undefined ? todayReps : (latestSession?.reps ?? 0);
      const resolvedErrors =
        todayErrors !== undefined ? todayErrors : (latestSession?.error_breakdown ?? []);
      const resolvedAngles =
        todayAngles !== undefined ? todayAngles : (latestSession?.avg_joint_angles ?? {});

      const payload = buildCoachRequestPayload({
        exerciseType,
        todayScore: resolvedScore,
        todayReps: resolvedReps,
        todayErrors: resolvedErrors,
        todayAngles: resolvedAngles,
        recentWorkouts: exerciseHistory,
        personalBest: pb,
      });

      const response = await fetchAICoachFeedback(payload);
      setFeedback(response);
    } finally {
      setLoading(false);
    }
  }, [exerciseType, personalBest, recentWorkouts, todayAngles, todayErrors, todayReps, todayScore]);

  useEffect(() => {
    setFeedback(null);
    if (autoFetch) {
      void loadBreakdown();
    }
  }, [autoFetch, exerciseType, loadBreakdown]);

  return (
    <section
      id={id}
      data-testid="ai-coach-card"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-600 dark:text-[#4cc9f0]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Personalized AI Coach
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {exerciseName} breakdown comparing today against your last 5 workouts &amp; PB.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadBreakdown()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {loading ? 'Analyzing…' : feedback ? 'Refresh Breakdown' : 'Get AI Coach Breakdown'}
        </button>
      </div>

      {loading && !feedback ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-pulse">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/70"
            />
          ))}
        </div>
      ) : feedback ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4 space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-[#4cc9f0]">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                Critique
              </p>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {feedback.critique}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4 space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-[#fbbf24]">
                <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                Focus Drill
              </p>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {feedback.focus_drill}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4 space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-[#6ee787]">
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                Next Session Target
              </p>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {feedback.next_session_target}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-4 space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <MessageSquareHeart className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
                Coach Note
              </p>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {feedback.encouragement}
              </p>
            </div>
          </div>

          {feedback.fallback && feedback.notice && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {feedback.notice}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-[#090d16]/40 px-4 py-5 text-xs text-slate-600 dark:text-slate-400">
          Tap <strong className="text-slate-900 dark:text-slate-200">Get AI Coach Breakdown</strong>{' '}
          to generate a targeted critique, corrective drill, and measurable next-set goal based on
          your recent sessions.
        </div>
      )}
    </section>
  );
};
