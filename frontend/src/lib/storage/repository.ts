import { INITIAL_BELIEVEFIT_STORE } from './seedData';
import { getSupabaseClient } from './supabaseClient';
import type { BelieveFitStore, StoredExerciseSession } from './types';

const STORAGE_KEY = 'believefit_state_v2';

export function loadStore(): BelieveFitStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return structuredClone(INITIAL_BELIEVEFIT_STORE);
    }
    const parsed = JSON.parse(raw) as Partial<BelieveFitStore>;
    return {
      ...structuredClone(INITIAL_BELIEVEFIT_STORE),
      ...parsed,
      profile: {
        ...INITIAL_BELIEVEFIT_STORE.profile,
        ...(parsed.profile ?? {}),
      },
      preferences: {
        ...INITIAL_BELIEVEFIT_STORE.preferences,
        ...(parsed.preferences ?? {}),
      },
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : INITIAL_BELIEVEFIT_STORE.sessions,
      meals: Array.isArray(parsed.meals) ? parsed.meals : INITIAL_BELIEVEFIT_STORE.meals,
      progressImages: Array.isArray(parsed.progressImages) ? parsed.progressImages : [],
    };
  } catch {
    return structuredClone(INITIAL_BELIEVEFIT_STORE);
  }
}

export function saveStore(store: BelieveFitStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Handle storage quota gracefully (e.g. large progress images)
  }
}

/**
 * Saves compact structured exercise metadata only (never raw webcam video).
 * Syncs to Supabase when VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are configured.
 */
export async function syncSessionToBackend(session: StoredExerciseSession): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    return;
  }

  try {
    await client.from('exercise_sessions').insert({
      id: session.id,
      user_id: session.userId,
      exercise_id: session.exerciseId,
      completed_at: session.completedAt,
      duration_ms: session.durationMs,
      total_reps: session.totalReps,
      completed_reps: session.completedReps,
      hold_duration_ms: session.holdDurationMs,
      average_form_score: session.averageFormScore,
      best_rep_score: session.bestRepScore,
      average_confidence: session.averageConfidence,
      low_confidence_frames: session.lowConfidenceFrames,
      dominant_feedback: session.dominantFeedback,
    });

    if (session.reps.length > 0) {
      await client.from('exercise_reps').insert(
        session.reps.map((r) => ({
          session_id: session.id,
          rep_number: r.repNumber,
          start_time_ms: r.startTimeMs,
          bottom_time_ms: r.bottomTimeMs,
          end_time_ms: r.endTimeMs,
          duration_ms: r.durationMs,
          min_metric: r.minMetric,
          max_metric: r.maxMetric,
          form_score: r.repScore,
          confidence_score: r.confidence,
          feedback_codes: r.feedbackCodes,
        }))
      );
    }
  } catch {
    // Offline or unmigrated Supabase table: local copy remains preserved
  }
}
