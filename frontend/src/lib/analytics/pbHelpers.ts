/**
 * Pure Personal Best comparison helpers (zero browser/DOM imports for Node unit tests).
 */

export interface PersonalBestRecord {
  id: string;
  user_id: string | null;
  exercise_type: string;
  best_score: number;
  reference_angles: Record<string, number>;
  clip_storage_path: string | null;
  achieved_at: string;
  synced_to_cloud: boolean;
}

export interface AngleDeltaItem {
  joint: string;
  label: string;
  todayDeg: number | null;
  bestDeg: number | null;
  deltaDeg: number | null;
}

/**
 * Returns true when the current workout accuracy score dips at least `threshold`
 * percentage points below the athlete's Personal Best score.
 */
export function isScoreDipBelowPB(
  currentScore: number | null | undefined,
  bestScore: number | null | undefined,
  threshold = 10
): boolean {
  if (
    typeof currentScore !== 'number' ||
    typeof bestScore !== 'number' ||
    !Number.isFinite(currentScore) ||
    !Number.isFinite(bestScore)
  ) {
    return false;
  }
  return bestScore - currentScore >= threshold;
}

/**
 * Computes rounded joint angle deltas (`today - personalBest`) across the union of joints.
 */
export function computeAngleDeltas(
  todayAngles: Record<string, number> | null | undefined,
  referenceAngles: Record<string, number> | null | undefined
): AngleDeltaItem[] {
  const today = todayAngles ?? {};
  const best = referenceAngles ?? {};
  const keys = Array.from(new Set([...Object.keys(best), ...Object.keys(today)])).sort();

  return keys.map((joint) => {
    const tVal = typeof today[joint] === 'number' && Number.isFinite(today[joint]) ? today[joint] : null;
    const bVal = typeof best[joint] === 'number' && Number.isFinite(best[joint]) ? best[joint] : null;
    const delta =
      tVal !== null && bVal !== null ? Math.round((tVal - bVal) * 10) / 10 : null;
    const label = joint
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());

    return {
      joint,
      label,
      todayDeg: tVal !== null ? Math.round(tVal * 10) / 10 : null,
      bestDeg: bVal !== null ? Math.round(bVal * 10) / 10 : null,
      deltaDeg: delta,
    };
  });
}
