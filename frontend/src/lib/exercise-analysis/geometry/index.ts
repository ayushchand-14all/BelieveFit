import type { NormalizedLandmark } from '../../pose/types';
import { LANDMARK_REGION_NAMES } from '../../pose/types';

export interface Point3D {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
  presence?: number;
}

export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface LandmarkQualityResult {
  isValid: boolean;
  confidence: number; // 0 to 1
  missingIndices: number[];
  missingRegions: string[];
  message: string | null;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function midpoint(a: Point3D, b: Point3D): Point3D {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: ((a.z ?? 0) + (b.z ?? 0)) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
    presence: Math.min(a.presence ?? 1, b.presence ?? 1),
  };
}

export function calculateVector(a: Point3D, b: Point3D): Vector3D {
  return {
    x: b.x - a.x,
    y: b.y - a.y,
    z: (b.z ?? 0) - (a.z ?? 0),
  };
}

export function calculateDistance(a: Point3D, b: Point3D, use3D = false): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (!use3D) {
    return Math.hypot(dx, dy);
  }
  const dz = (b.z ?? 0) - (a.z ?? 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Calculates angle ABC in degrees (0-180) at vertex B.
 */
export function calculateAngle(a: Point3D, b: Point3D, c: Point3D, use3D = false): number {
  const ba = calculateVector(b, a);
  const bc = calculateVector(b, c);

  const dot = use3D
    ? ba.x * bc.x + ba.y * bc.y + ba.z * bc.z
    : ba.x * bc.x + ba.y * bc.y;

  const magBA = use3D ? Math.sqrt(ba.x ** 2 + ba.y ** 2 + ba.z ** 2) : Math.hypot(ba.x, ba.y);
  const magBC = use3D ? Math.sqrt(bc.x ** 2 + bc.y ** 2 + bc.z ** 2) : Math.hypot(bc.x, bc.y);

  if (magBA < 1e-6 || magBC < 1e-6) {
    return 0;
  }

  const cosAngle = clamp(dot / (magBA * magBC), -1, 1);
  return (Math.acos(cosAngle) * 180) / Math.PI;
}

export function calculateVelocity(prev: Point3D, curr: Point3D, deltaTimeS: number): number {
  if (deltaTimeS <= 1e-5) {
    return 0;
  }
  return calculateDistance(prev, curr) / deltaTimeS;
}

export function calculateAngleVelocity(
  prevAngleDeg: number,
  currAngleDeg: number,
  deltaTimeS: number
): number {
  if (deltaTimeS <= 1e-5) {
    return 0;
  }
  return (currAngleDeg - prevAngleDeg) / deltaTimeS;
}

/**
 * Horizontal deviation (degrees) of vector A -> B from the horizontal axis.
 * 0 deg = perfectly horizontal, 90 deg = perfectly vertical.
 */
export function calculateHorizontalDeviation(a: Point3D, b: Point3D): number {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dx < 1e-6 && dy < 1e-6) {
    return 0;
  }
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/**
 * Vertical deviation (degrees) of vector A -> B from the vertical axis.
 * 0 deg = perfectly upright/vertical, 90 deg = perfectly horizontal.
 */
export function calculateVerticalDeviation(a: Point3D, b: Point3D): number {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dx < 1e-6 && dy < 1e-6) {
    return 0;
  }
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/**
 * Measures how closely 3 points A-B-C lie on a straight line.
 * Returns 0-100 where 100 means perfectly collinear (180 deg).
 */
export function calculateAlignment(a: Point3D, b: Point3D, c: Point3D, toleranceDeg = 35): number {
  const angle = calculateAngle(a, b, c);
  const deviation = Math.abs(180 - angle);
  return normalizeScore(deviation, 0, toleranceDeg, true);
}

/**
 * Maps a raw metric value into a 0-100 score.
 * If lowerIsBetter is true, idealValue <= worstValue gives 100 at idealValue and 0 at worstValue.
 */
export function normalizeScore(
  value: number,
  idealValue: number,
  worstValue: number,
  lowerIsBetter = false
): number {
  if (Math.abs(worstValue - idealValue) < 1e-6) {
    return 100;
  }
  if (lowerIsBetter) {
    if (value <= idealValue) return 100;
    if (value >= worstValue) return 0;
    return clamp(((worstValue - value) / (worstValue - idealValue)) * 100, 0, 100);
  }
  if (value >= idealValue) return 100;
  if (value <= worstValue) return 0;
  return clamp(((value - worstValue) / (idealValue - worstValue)) * 100, 0, 100);
}

/**
 * Computes average landmark visibility/presence confidence (0 to 1) across required indices.
 */
export function calculateConfidence(
  landmarks: NormalizedLandmark[],
  indices: number[]
): number {
  if (!landmarks.length || !indices.length) {
    return 0;
  }
  let total = 0;
  let count = 0;
  for (const idx of indices) {
    const lm = landmarks[idx];
    if (!lm) {
      total += 0;
      count += 1;
      continue;
    }
    const vis = lm.visibility ?? 1;
    const pres = lm.presence ?? 1;
    const inFrame = lm.x >= -0.05 && lm.x <= 1.05 && lm.y >= -0.05 && lm.y <= 1.05;
    total += inFrame ? Math.min(vis, pres) : 0;
    count += 1;
  }
  return count > 0 ? clamp(total / count, 0, 1) : 0;
}

/**
 * Verifies required landmarks are visible and inside the camera frame.
 * Groups missing indices into readable body region names so users know what to adjust.
 */
export function checkRequiredLandmarks(
  landmarks: NormalizedLandmark[],
  requiredIndices: number[],
  minVisibility = 0.55,
  minOverallConfidence = 0.65
): LandmarkQualityResult {
  const missingIndices: number[] = [];
  const regionSet = new Set<string>();

  for (const idx of requiredIndices) {
    const lm = landmarks[idx];
    const vis = lm?.visibility ?? 0;
    const pres = lm?.presence ?? 1;
    const inFrame = !!lm && lm.x >= 0.01 && lm.x <= 0.99 && lm.y >= 0.01 && lm.y <= 0.99;
    if (!lm || !inFrame || vis < minVisibility || pres < minVisibility) {
      missingIndices.push(idx);
      const rawName = LANDMARK_REGION_NAMES[idx] ?? 'body';
      const simplified = rawName.replace(/^(left|right)\s+/i, '');
      regionSet.add(simplified);
    }
  }

  const confidence = calculateConfidence(landmarks, requiredIndices);
  const missingRegions = Array.from(regionSet);
  const isValid = missingIndices.length === 0 && confidence >= minOverallConfidence;

  let message: string | null = null;
  if (!isValid) {
    if (missingRegions.length > 0) {
      const joined = missingRegions.slice(0, 3).join(', ');
      message = `Your ${joined} ${missingRegions.length === 1 ? 'is' : 'are'} not clearly visible. Adjust the camera or step back.`;
    } else {
      message = 'Camera position needs adjustment. Improve lighting or keep your full body in frame.';
    }
  }

  return {
    isValid,
    confidence,
    missingIndices,
    missingRegions,
    message,
  };
}

/** Selects the better-visible side ('left' or 'right') for side-view biomechanical checks. */
export function pickDominantSide(landmarks: NormalizedLandmark[]): 'left' | 'right' {
  const leftAvg = calculateConfidence(landmarks, [11, 23, 25, 27]);
  const rightAvg = calculateConfidence(landmarks, [12, 24, 26, 28]);
  return leftAvg >= rightAvg ? 'left' : 'right';
}
