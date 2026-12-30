import type { User } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/storage/supabaseClient';
import type {
  WorkoutErrorEntry,
  WorkoutSessionInput,
  WorkoutSessionRecord,
  WorkoutSource,
} from '../lib/analytics/workoutAnalytics';

export type {
  WorkoutErrorEntry,
  WorkoutSessionInput,
  WorkoutSessionRecord,
  WorkoutSource,
};

const WORKOUT_HISTORY_STORAGE_KEY = 'believefit_workout_history_v1';
const savedSessionsByClientId = new Map<string, Promise<WorkoutSessionRecord>>();

function sanitizeNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeAngles(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = sanitizeNumber(v, Number.NaN);
    if (Number.isFinite(num)) {
      result[k] = Math.round(num * 10) / 10;
    }
  }
  return result;
}

function sanitizeErrors(raw: unknown): WorkoutErrorEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: WorkoutErrorEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const issue = typeof obj.issue === 'string' ? obj.issue.trim() : '';
    if (!issue) continue;
    const entry: WorkoutErrorEntry = {
      issue,
      count: Math.max(1, Math.round(sanitizeNumber(obj.count, 1))),
    };
    if (typeof obj.code === 'string' && obj.code.trim()) {
      entry.code = obj.code.trim();
    }
    if (obj.severity === 'warning' || obj.severity === 'high') {
      entry.severity = obj.severity;
    }
    if (typeof obj.joint === 'string' && obj.joint.trim()) {
      entry.joint = obj.joint.trim();
    }
    out.push(entry);
  }
  return out;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `wk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readLocalHistory(): WorkoutSessionRecord[] {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(WORKOUT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'))
      .map((row): WorkoutSessionRecord => ({
        id: typeof row.id === 'string' ? row.id : generateId(),
        user_id: typeof row.user_id === 'string' ? row.user_id : null,
        exercise_type: typeof row.exercise_type === 'string' ? row.exercise_type : 'squat',
        accuracy_score: sanitizeNumber(row.accuracy_score, 0),
        reps: Math.max(0, Math.round(sanitizeNumber(row.reps, 0))),
        duration_seconds: Math.max(0, Math.round(sanitizeNumber(row.duration_seconds, 0))),
        avg_joint_angles: sanitizeAngles(row.avg_joint_angles),
        error_breakdown: sanitizeErrors(row.error_breakdown),
        source: row.source === 'upload' ? 'upload' : 'live',
        created_at:
          typeof row.created_at === 'string' && !Number.isNaN(new Date(row.created_at).getTime())
            ? row.created_at
            : new Date().toISOString(),
        synced_to_cloud: Boolean(row.synced_to_cloud),
      }))
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  } catch {
    return [];
  }
}

function writeLocalHistory(records: WorkoutSessionRecord[]): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(WORKOUT_HISTORY_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Gracefully ignore storage quota limits
  }
}

function upsertLocalRecord(record: WorkoutSessionRecord): void {
  const existing = readLocalHistory();
  const idx = existing.findIndex((r) => r.id === record.id);
  if (idx >= 0) {
    existing[idx] = record;
  } else {
    existing.push(record);
  }
  existing.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  writeLocalHistory(existing);
}

/**
 * Safely retrieves the currently authenticated Supabase user, returning null when
 * Supabase is unconfigured, the user is in guest mode, or the network is unavailable.
 */
export async function getSupabaseAuthUser(): Promise<User | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user) {
      return null;
    }
    return data.user;
  } catch {
    return null;
  }
}

/**
 * Saves a workout session to Supabase `public.workouts` when authenticated,
 * with automatic `localStorage` fallback for guests or offline environments.
 * Deduplicates concurrent or repeated saves by `clientSessionId`.
 */
export function saveWorkoutSession(
  session: WorkoutSessionInput
): Promise<WorkoutSessionRecord> {
  const clientKey = session.clientSessionId?.trim() || '';
  if (clientKey) {
    const existingPromise = savedSessionsByClientId.get(clientKey);
    if (existingPromise) {
      return existingPromise;
    }
    const existingLocal = readLocalHistory().find((r) => r.id === clientKey);
    if (existingLocal) {
      const resolved = Promise.resolve(existingLocal);
      savedSessionsByClientId.set(clientKey, resolved);
      return resolved;
    }
  }

  const dedupeId = clientKey || generateId();

  const createdAt =
    session.created_at && !Number.isNaN(new Date(session.created_at).getTime())
      ? session.created_at
      : new Date().toISOString();

  const normalizedRecord: WorkoutSessionRecord = {
    id: dedupeId,
    user_id: null,
    exercise_type: session.exercise_type,
    accuracy_score: Math.round(Math.max(0, Math.min(100, sanitizeNumber(session.accuracy_score, 0))) * 10) / 10,
    reps: Math.max(0, Math.round(sanitizeNumber(session.reps, 0))),
    duration_seconds: Math.max(0, Math.round(sanitizeNumber(session.duration_seconds, 0))),
    avg_joint_angles: sanitizeAngles(session.avg_joint_angles),
    error_breakdown: sanitizeErrors(session.error_breakdown),
    source: session.source === 'upload' ? 'upload' : 'live',
    created_at: createdAt,
    synced_to_cloud: false,
  };

  const persistTask = (async (): Promise<WorkoutSessionRecord> => {
    const client = getSupabaseClient();
    const user = await getSupabaseAuthUser();

    if (client && user) {
      try {
        const insertPayload = {
          user_id: user.id,
          exercise_type: normalizedRecord.exercise_type,
          accuracy_score: normalizedRecord.accuracy_score,
          reps: normalizedRecord.reps,
          duration_seconds: normalizedRecord.duration_seconds,
          avg_joint_angles: normalizedRecord.avg_joint_angles,
          error_breakdown: normalizedRecord.error_breakdown,
          source: normalizedRecord.source,
          created_at: normalizedRecord.created_at,
        };
        const { data, error } = await client
          .from('workouts')
          .insert(insertPayload)
          .select('*')
          .single();

        if (!error && data) {
          const cloudRecord: WorkoutSessionRecord = {
            id: typeof data.id === 'string' ? data.id : dedupeId,
            user_id: typeof data.user_id === 'string' ? data.user_id : user.id,
            exercise_type:
              typeof data.exercise_type === 'string'
                ? data.exercise_type
                : normalizedRecord.exercise_type,
            accuracy_score: sanitizeNumber(data.accuracy_score, normalizedRecord.accuracy_score),
            reps: Math.max(0, Math.round(sanitizeNumber(data.reps, normalizedRecord.reps))),
            duration_seconds: Math.max(
              0,
              Math.round(sanitizeNumber(data.duration_seconds, normalizedRecord.duration_seconds))
            ),
            avg_joint_angles: sanitizeAngles(data.avg_joint_angles),
            error_breakdown: sanitizeErrors(data.error_breakdown),
            source: data.source === 'upload' ? 'upload' : 'live',
            created_at:
              typeof data.created_at === 'string' ? data.created_at : normalizedRecord.created_at,
            synced_to_cloud: true,
          };
          upsertLocalRecord(cloudRecord);
          return cloudRecord;
        }
      } catch {
        // Offline or unmigrated schema: fall through cleanly to localStorage fallback
      }
    }

    upsertLocalRecord(normalizedRecord);
    return normalizedRecord;
  })();

  if (clientKey) {
    savedSessionsByClientId.set(clientKey, persistTask);
  }
  return persistTask;
}

/**
 * Fetches chronological workout history from Supabase `public.workouts` when authenticated,
 * falling back cleanly to `localStorage` for guests or offline sessions.
 */
export async function getWorkoutHistory(exerciseType?: string): Promise<WorkoutSessionRecord[]> {
  const client = getSupabaseClient();
  const user = await getSupabaseAuthUser();

  if (client && user) {
    try {
      let query = client
        .from('workouts')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      if (exerciseType && exerciseType !== 'all') {
        query = query.eq('exercise_type', exerciseType);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mapped: WorkoutSessionRecord[] = data.map((row) => ({
          id: String(row.id),
          user_id: typeof row.user_id === 'string' ? row.user_id : user.id,
          exercise_type: typeof row.exercise_type === 'string' ? row.exercise_type : 'squat',
          accuracy_score: sanitizeNumber(row.accuracy_score, 0),
          reps: Math.max(0, Math.round(sanitizeNumber(row.reps, 0))),
          duration_seconds: Math.max(0, Math.round(sanitizeNumber(row.duration_seconds, 0))),
          avg_joint_angles: sanitizeAngles(row.avg_joint_angles),
          error_breakdown: sanitizeErrors(row.error_breakdown),
          source: row.source === 'upload' ? 'upload' : 'live',
          created_at:
            typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
          synced_to_cloud: true,
        }));
        if (!exerciseType || exerciseType === 'all') {
          writeLocalHistory(mapped);
        }
        return mapped;
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  const local = readLocalHistory();
  if (exerciseType && exerciseType !== 'all') {
    return local.filter((r) => r.exercise_type === exerciseType);
  }
  return local;
}
