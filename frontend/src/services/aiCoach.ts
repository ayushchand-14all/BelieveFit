import type { WorkoutErrorEntry, WorkoutSessionRecord } from '../lib/analytics/workoutAnalytics';
import type { PersonalBestRecord } from '../lib/analytics/pbHelpers';

export interface CoachFeedbackRequest {
  exercise_type: string;
  today_session: {
    accuracy_score: number;
    reps: number;
    error_breakdown: WorkoutErrorEntry[];
    avg_joint_angles?: Record<string, number>;
  };
  recent_workouts: Array<{
    exercise_type: string;
    accuracy_score: number;
    reps: number;
    created_at: string;
    error_breakdown?: WorkoutErrorEntry[];
  }>;
  personal_best: {
    best_score: number;
    reference_angles: Record<string, number>;
  } | null;
}

export interface CoachFeedbackResponse {
  critique: string;
  focus_drill: string;
  next_session_target: string;
  encouragement: string;
  fallback?: boolean;
  notice?: string;
  model?: string;
}

function buildLocalOfflineFeedback(req: CoachFeedbackRequest): CoachFeedbackResponse {
  const exerciseLabel = req.exercise_type.replace(/-/g, ' ');
  const score = Math.round(req.today_session.accuracy_score);
  const topErr = req.today_session.error_breakdown[0]?.issue;
  const pbScore = req.personal_best ? Math.round(req.personal_best.best_score) : null;

  const critique =
    pbScore !== null
      ? score >= pbScore
        ? `Strong ${exerciseLabel} session at ${score}%, matching or setting a new ${pbScore}% personal best.`
        : `Today's ${exerciseLabel} scored ${score}%, ${pbScore - score}% below your ${pbScore}% personal best.${topErr ? ` Main focus: ${topErr}.` : ''}`
      : `Baseline ${exerciseLabel} session recorded at ${score}% across ${req.today_session.reps} reps.${topErr ? ` Watch out for: ${topErr}.` : ''}`;

  const target = Math.min(100, Math.max(score + 4, pbScore ?? score + 4));

  return {
    critique,
    focus_drill: topErr
      ? `Run 2 slow control warm-up sets focused strictly on correcting "${topErr.toLowerCase()}".`
      : 'Perform 2 slow 3-second lowering tempo sets to lock in joint alignment.',
    next_session_target: `Hit ${target}%+ accuracy on your next ${exerciseLabel} workout with clean rep symmetry.`,
    encouragement: 'Every controlled rep builds your baseline — stay consistent.',
    fallback: true,
    notice: 'Offline coaching summary shown (backend unreachable).',
  };
}

export function buildCoachRequestPayload(params: {
  exerciseType: string;
  todayScore: number;
  todayReps: number;
  todayErrors: WorkoutErrorEntry[];
  todayAngles?: Record<string, number>;
  recentWorkouts: readonly WorkoutSessionRecord[];
  personalBest: PersonalBestRecord | null;
}): CoachFeedbackRequest {
  const recentFive = params.recentWorkouts
    .filter((w) => w.exercise_type === params.exerciseType)
    .slice(-5)
    .map((w) => ({
      exercise_type: w.exercise_type,
      accuracy_score: Math.round(w.accuracy_score),
      reps: w.reps,
      created_at: w.created_at,
      error_breakdown: w.error_breakdown.slice(0, 3),
    }));

  return {
    exercise_type: params.exerciseType,
    today_session: {
      accuracy_score: Math.round(params.todayScore),
      reps: params.todayReps,
      error_breakdown: params.todayErrors.slice(0, 5),
      avg_joint_angles: params.todayAngles ?? {},
    },
    recent_workouts: recentFive,
    personal_best: params.personalBest
      ? {
          best_score: Math.round(params.personalBest.best_score),
          reference_angles: params.personalBest.reference_angles,
        }
      : null,
  };
}

/**
 * Requests a personalized coaching breakdown from `POST /api/coach/feedback`.
 * Falls back cleanly to a deterministic local summary if offline or unreachable.
 */
export async function fetchAICoachFeedback(
  payload: CoachFeedbackRequest
): Promise<CoachFeedbackResponse> {
  const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '')
    .trim()
    .replace(/\/+$/, '');
  const endpoint = `${apiBase}/api/coach/feedback`;

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 16_000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.ok) {
        return buildLocalOfflineFeedback(payload);
      }
      const data = (await response.json()) as Partial<CoachFeedbackResponse>;
      if (
        typeof data.critique === 'string' &&
        typeof data.focus_drill === 'string' &&
        typeof data.next_session_target === 'string' &&
        typeof data.encouragement === 'string'
      ) {
        return {
          critique: data.critique,
          focus_drill: data.focus_drill,
          next_session_target: data.next_session_target,
          encouragement: data.encouragement,
          fallback: Boolean(data.fallback),
          notice: typeof data.notice === 'string' ? data.notice : undefined,
          model: typeof data.model === 'string' ? data.model : undefined,
        };
      }
      return buildLocalOfflineFeedback(payload);
    } finally {
      window.clearTimeout(timeoutId);
    }
  } catch {
    return buildLocalOfflineFeedback(payload);
  }
}
