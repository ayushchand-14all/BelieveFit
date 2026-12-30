import { getSupabaseClient } from '../lib/storage/supabaseClient';
import { compressWorkoutVideo } from '../lib/utils/videoUpload';
import {
  computeAngleDeltas,
  isScoreDipBelowPB,
  type AngleDeltaItem,
  type PersonalBestRecord,
} from '../lib/analytics/pbHelpers';
import { getSupabaseAuthUser } from './workoutHistory';

export { computeAngleDeltas, isScoreDipBelowPB };
export type { AngleDeltaItem, PersonalBestRecord };

export interface PBClipUploadResult {
  storagePath: string;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  width: number;
  height: number;
}

const PB_STORAGE_KEY = 'believefit_personal_bests_v1';
const PB_BUCKET = 'pb-clips';

function sanitizeNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeAngles(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = sanitizeNumber(v, Number.NaN);
    if (Number.isFinite(n)) {
      out[k] = Math.round(n * 10) / 10;
    }
  }
  return out;
}

function readLocalPBs(): Record<string, PersonalBestRecord> {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(PB_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, PersonalBestRecord> = {};
    for (const [ex, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const row = val as Record<string, unknown>;
      out[ex] = {
        id: typeof row.id === 'string' ? row.id : `pb-${ex}`,
        user_id: typeof row.user_id === 'string' ? row.user_id : null,
        exercise_type: typeof row.exercise_type === 'string' ? row.exercise_type : ex,
        best_score: sanitizeNumber(row.best_score, 0),
        reference_angles: sanitizeAngles(row.reference_angles),
        clip_storage_path: typeof row.clip_storage_path === 'string' ? row.clip_storage_path : null,
        achieved_at:
          typeof row.achieved_at === 'string' && !Number.isNaN(new Date(row.achieved_at).getTime())
            ? row.achieved_at
            : new Date().toISOString(),
        synced_to_cloud: Boolean(row.synced_to_cloud),
      };
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalPBs(map: Record<string, PersonalBestRecord>): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(PB_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function mapSupabasePBRow(row: Record<string, unknown>): PersonalBestRecord {
  const exercise = typeof row.exercise_type === 'string' ? row.exercise_type : 'squat';
  return {
    id: typeof row.id === 'string' ? row.id : `pb-${exercise}`,
    user_id: typeof row.user_id === 'string' ? row.user_id : null,
    exercise_type: exercise,
    best_score: sanitizeNumber(row.best_score, 0),
    reference_angles: sanitizeAngles(row.reference_angles),
    clip_storage_path: typeof row.clip_storage_path === 'string' ? row.clip_storage_path : null,
    achieved_at:
      typeof row.achieved_at === 'string' ? row.achieved_at : new Date().toISOString(),
    synced_to_cloud: true,
  };
}

/**
 * Fetches all Personal Best records for the current user (Supabase when authenticated,
 * localStorage fallback for guests).
 */
export async function getAllPersonalBests(): Promise<Record<string, PersonalBestRecord>> {
  const client = getSupabaseClient();
  const user = await getSupabaseAuthUser();

  if (client && user) {
    try {
      const { data, error } = await client
        .from('personal_bests')
        .select('*')
        .eq('user_id', user.id);

      if (!error && Array.isArray(data)) {
        const mapped: Record<string, PersonalBestRecord> = {};
        for (const row of data) {
          const rec = mapSupabasePBRow(row as Record<string, unknown>);
          mapped[rec.exercise_type] = rec;
        }
        writeLocalPBs(mapped);
        return mapped;
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  return readLocalPBs();
}

/**
 * Fetches the Personal Best record for a single exercise.
 */
export async function getPersonalBest(exerciseType: string): Promise<PersonalBestRecord | null> {
  const client = getSupabaseClient();
  const user = await getSupabaseAuthUser();

  if (client && user) {
    try {
      const { data, error } = await client
        .from('personal_bests')
        .select('*')
        .eq('user_id', user.id)
        .eq('exercise_type', exerciseType)
        .maybeSingle();

      if (!error) {
        if (!data) {
          return null;
        }
        const rec = mapSupabasePBRow(data as Record<string, unknown>);
        const local = readLocalPBs();
        local[exerciseType] = rec;
        writeLocalPBs(local);
        return rec;
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  const local = readLocalPBs();
  return local[exerciseType] ?? null;
}

/**
 * Upserts a Personal Best score, reference joint angles, and optional Storage clip path.
 * Preserves any existing `clip_storage_path` if `clipPath` is omitted (`undefined`).
 */
export async function upsertPersonalBest(
  exerciseType: string,
  score: number,
  referenceAngles: Record<string, number>,
  clipPath?: string | null
): Promise<PersonalBestRecord> {
  const local = readLocalPBs();
  const existingLocal = local[exerciseType];
  const resolvedScore = Math.round(Math.max(0, Math.min(100, sanitizeNumber(score, 0))) * 10) / 10;
  const resolvedAngles = sanitizeAngles(referenceAngles);
  const resolvedClipPath =
    clipPath !== undefined ? clipPath : (existingLocal?.clip_storage_path ?? null);
  const achievedAt = new Date().toISOString();

  const client = getSupabaseClient();
  const user = await getSupabaseAuthUser();

  if (client && user) {
    try {
      const payload: Record<string, unknown> = {
        user_id: user.id,
        exercise_type: exerciseType,
        best_score: resolvedScore,
        reference_angles: resolvedAngles,
        achieved_at: achievedAt,
      };
      if (clipPath !== undefined) {
        payload.clip_storage_path = clipPath;
      }

      const { data, error } = await client
        .from('personal_bests')
        .upsert(payload, { onConflict: 'user_id,exercise_type' })
        .select('*')
        .single();

      if (!error && data) {
        const saved = mapSupabasePBRow(data as Record<string, unknown>);
        local[exerciseType] = saved;
        writeLocalPBs(local);
        return saved;
      }
    } catch {
      // Fall through to localStorage fallback
    }
  }

  const fallbackRecord: PersonalBestRecord = {
    id: existingLocal?.id ?? `pb-${exerciseType}`,
    user_id: user?.id ?? null,
    exercise_type: exerciseType,
    best_score: resolvedScore,
    reference_angles: resolvedAngles,
    clip_storage_path: resolvedClipPath,
    achieved_at: achievedAt,
    synced_to_cloud: false,
  };
  local[exerciseType] = fallbackRecord;
  writeLocalPBs(local);
  return fallbackRecord;
}

/**
 * Compresses the PB clip client-side using BelieveFit's existing WebCodecs/mediabunny
 * compressor and uploads it to `pb-clips/{userId}/{exerciseType}.{ext}` with upsert: true.
 * Removes any stale prior clip path if the extension changed so each user stores at most
 * one benchmark video per exercise.
 */
export async function uploadPBClip(
  userId: string,
  exerciseType: string,
  videoBlob: Blob,
  previousClipPath?: string | null,
  onProgress?: (progress: number) => void
): Promise<PBClipUploadResult> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase Storage is not configured in this environment.');
  }

  const safeExercise = exerciseType.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sourceFile =
    videoBlob instanceof File
      ? videoBlob
      : new File(
          [videoBlob],
          `${safeExercise}_pb.${videoBlob.type.toLowerCase().includes('webm') ? 'webm' : 'mp4'}`,
          { type: videoBlob.type || 'video/mp4' }
        );

  const compressed = await compressWorkoutVideo(sourceFile, {
    maxShortEdge: 540,
    targetBitrate: 900_000,
    maxOutputBytes: 12 * 1024 * 1024,
    stripAudio: true,
    onProgress: (p) => onProgress?.(p),
  });

  const isWebm = compressed.file.type.toLowerCase().includes('webm');
  const ext = isWebm ? 'webm' : 'mp4';
  const contentType = isWebm ? 'video/webm' : 'video/mp4';
  const storagePath = `${userId}/${safeExercise}.${ext}`;

  const { error: uploadError } = await client.storage
    .from(PB_BUCKET)
    .upload(storagePath, compressed.file, {
      upsert: true,
      contentType,
      cacheControl: '3600',
    });

  if (uploadError) {
    throw new Error(uploadError.message || 'Failed to upload benchmark clip.');
  }

  // Keep at most one benchmark clip per exercise if extension changed (e.g. .webm -> .mp4).
  if (previousClipPath && previousClipPath !== storagePath) {
    try {
      await client.storage.from(PB_BUCKET).remove([previousClipPath]);
    } catch {
      // Non-fatal cleanup warning
    }
  }

  return {
    storagePath,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
    savedPercent: compressed.savedPercent,
    width: compressed.width,
    height: compressed.height,
  };
}

/**
 * Generates a short-lived signed URL for playing back a private `pb-clips` video.
 */
export async function getPBClipSignedUrl(
  storagePath: string | null | undefined,
  expiresInSec = 3600
): Promise<string | null> {
  if (!storagePath) {
    return null;
  }
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }
  try {
    const { data, error } = await client.storage
      .from(PB_BUCKET)
      .createSignedUrl(storagePath, expiresInSec);
    if (error || !data?.signedUrl) {
      return null;
    }
    return data.signedUrl;
  } catch {
    return null;
  }
}
