/**
 * Pure TypeScript workout analytics and schema types (zero DOM/browser imports)
 * so unit tests can execute directly in Node.
 */

export type WorkoutSource = 'live' | 'upload';

export interface WorkoutErrorEntry {
  code?: string;
  issue: string;
  count: number;
  severity?: 'warning' | 'high';
  joint?: string;
}

export interface WorkoutSessionInput {
  /** Optional idempotency key to prevent duplicate saves on React re-renders. */
  clientSessionId?: string;
  exercise_type: string;
  accuracy_score: number;
  reps: number;
  duration_seconds: number;
  avg_joint_angles: Record<string, number>;
  error_breakdown: WorkoutErrorEntry[];
  source: WorkoutSource;
  created_at?: string;
}

export interface WorkoutSessionRecord {
  id: string;
  user_id: string | null;
  exercise_type: string;
  accuracy_score: number;
  reps: number;
  duration_seconds: number;
  avg_joint_angles: Record<string, number>;
  error_breakdown: WorkoutErrorEntry[];
  source: WorkoutSource;
  created_at: string;
  synced_to_cloud: boolean;
}

export interface YesterdayVsTodaySummary {
  todayExercises: string[];
  yesterdayExercises: string[];
  todayCount: number;
  yesterdayCount: number;
  streakDays: number;
  topWeeklyMistake: { issue: string; count: number } | null;
}

export interface ExerciseImprovementSummary {
  startingScore: number | null;
  latestScore: number | null;
  personalBest: number | null;
  netImprovement: number | null;
  sessionCount: number;
}

/**
 * Formats an ISO timestamp or Date as a local calendar date key `YYYY-MM-DD`.
 */
export function toLocalDateKey(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, deltaDays: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + deltaDays);
  return next;
}

/**
 * Counts consecutive local calendar days with >= 1 workout ending today or yesterday.
 */
export function computeDailyStreak(
  workouts: readonly WorkoutSessionRecord[],
  now: Date = new Date()
): number {
  const activeDays = new Set<string>();
  for (const w of workouts) {
    const key = toLocalDateKey(w.created_at);
    if (key) {
      activeDays.add(key);
    }
  }
  if (activeDays.size === 0) {
    return 0;
  }

  const todayKey = toLocalDateKey(now);
  const yesterdayKey = toLocalDateKey(addDays(now, -1));

  let cursorOffset: number;
  if (activeDays.has(todayKey)) {
    cursorOffset = 0;
  } else if (activeDays.has(yesterdayKey)) {
    cursorOffset = -1;
  } else {
    return 0;
  }

  let streak = 0;
  while (activeDays.has(toLocalDateKey(addDays(now, cursorOffset)))) {
    streak += 1;
    cursorOffset -= 1;
  }
  return streak;
}

/**
 * Aggregates `error_breakdown` counts over the past `days` days (inclusive of today).
 */
export function computeTopRecurringMistake(
  workouts: readonly WorkoutSessionRecord[],
  days = 7,
  now: Date = new Date()
): { issue: string; count: number } | null {
  const cutoffMs = now.getTime() - Math.max(1, days) * 24 * 60 * 60 * 1000;
  const counts = new Map<string, number>();

  for (const workout of workouts) {
    const ts = new Date(workout.created_at).getTime();
    if (Number.isNaN(ts) || ts < cutoffMs || ts > now.getTime() + 60_000) {
      continue;
    }
    if (!Array.isArray(workout.error_breakdown)) {
      continue;
    }
    for (const entry of workout.error_breakdown) {
      if (!entry || typeof entry.issue !== 'string') continue;
      const issue = entry.issue.trim();
      if (!issue) continue;
      const inc =
        typeof entry.count === 'number' && Number.isFinite(entry.count) && entry.count > 0
          ? Math.round(entry.count)
          : 1;
      counts.set(issue, (counts.get(issue) ?? 0) + inc);
    }
  }

  let top: { issue: string; count: number } | null = null;
  for (const [issue, count] of counts.entries()) {
    if (!top || count > top.count || (count === top.count && issue < top.issue)) {
      top = { issue, count };
    }
  }
  return top;
}

/**
 * Computes exercises completed yesterday vs today, streak count, and top weekly mistake.
 */
export function computeYesterdayVsToday(
  workouts: readonly WorkoutSessionRecord[],
  now: Date = new Date()
): YesterdayVsTodaySummary {
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = toLocalDateKey(addDays(now, -1));

  const todayExerciseSet = new Set<string>();
  const yesterdayExerciseSet = new Set<string>();
  let todayCount = 0;
  let yesterdayCount = 0;

  for (const workout of workouts) {
    const key = toLocalDateKey(workout.created_at);
    if (key === todayKey) {
      todayCount += 1;
      todayExerciseSet.add(workout.exercise_type);
    } else if (key === yesterdayKey) {
      yesterdayCount += 1;
      yesterdayExerciseSet.add(workout.exercise_type);
    }
  }

  return {
    todayExercises: Array.from(todayExerciseSet),
    yesterdayExercises: Array.from(yesterdayExerciseSet),
    todayCount,
    yesterdayCount,
    streakDays: computeDailyStreak(workouts, now),
    topWeeklyMistake: computeTopRecurringMistake(workouts, 7, now),
  };
}

/**
 * Computes starting score (first chronological session), latest score, personal best,
 * and net improvement (`latest - starting`) for a given exercise type.
 */
export function computeExerciseImprovement(
  workouts: readonly WorkoutSessionRecord[],
  exerciseType: string
): ExerciseImprovementSummary {
  const filtered = workouts
    .filter((w) => w.exercise_type === exerciseType && Number.isFinite(w.accuracy_score))
    .slice()
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  if (filtered.length === 0) {
    return {
      startingScore: null,
      latestScore: null,
      personalBest: null,
      netImprovement: null,
      sessionCount: 0,
    };
  }

  const startingScore = Math.round(filtered[0].accuracy_score);
  const latestScore = Math.round(filtered[filtered.length - 1].accuracy_score);
  const personalBest = Math.round(Math.max(...filtered.map((w) => w.accuracy_score)));

  return {
    startingScore,
    latestScore,
    personalBest,
    netImprovement: latestScore - startingScore,
    sessionCount: filtered.length,
  };
}
