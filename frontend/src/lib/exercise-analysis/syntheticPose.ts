import type { NormalizedLandmark, PoseFrame } from '../pose/types';
import type { SupportedExerciseId } from './exercises/types';

export type SyntheticPoseMode = 'good' | 'poor' | 'low-confidence';

function makeEmptyPose(visibility = 0.96): NormalizedLandmark[] {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility, presence: visibility }));
}

function setPt(
  lms: NormalizedLandmark[],
  idx: number,
  x: number,
  y: number,
  visibility = 0.96
): void {
  lms[idx] = { x, y, z: 0, visibility, presence: visibility };
}

/**
 * Generates deterministic, anatomically coherent 33-point landmarks for preview/demo mode
 * and automated testing when a physical webcam is unavailable or permission is denied.
 */
export function generateSyntheticPoseFrame(
  exerciseId: SupportedExerciseId,
  elapsedMs: number,
  mode: SyntheticPoseMode = 'good'
): PoseFrame {
  const vis = mode === 'low-confidence' ? 0.35 : 0.95;
  const lms = makeEmptyPose(vis);

  // Smooth sinusoidal rep cycle (~2.6 seconds per rep)
  const phase = (Math.sin((elapsedMs / 1000) * Math.PI * 0.8 - Math.PI / 2) + 1) / 2;
  const wobble = mode === 'poor' ? 0.045 * Math.sin(elapsedMs / 190) : 0;

  if (exerciseId === 'squat') {
    const hipDrop = mode === 'poor' ? 0.14 * phase : 0.24 * phase;
    const kneeForward = mode === 'poor' ? 0.08 * phase : 0.05 * phase;
    const torsoLean = mode === 'poor' ? 0.14 * phase : 0.045 * phase;

    setPt(lms, 0, 0.52 + torsoLean, 0.2 + hipDrop * 0.85, vis);
    setPt(lms, 11, 0.44 + torsoLean, 0.28 + hipDrop * 0.85, vis);
    setPt(lms, 12, 0.58 + torsoLean, 0.28 + hipDrop * 0.85, vis);
    setPt(lms, 13, 0.42 + torsoLean, 0.42 + hipDrop * 0.65, vis);
    setPt(lms, 14, 0.6 + torsoLean, 0.42 + hipDrop * 0.65, vis);
    setPt(lms, 15, 0.46 + torsoLean, 0.36 + hipDrop * 0.55, vis);
    setPt(lms, 16, 0.56 + torsoLean, 0.36 + hipDrop * 0.55, vis);

    setPt(lms, 23, 0.45, 0.5 + hipDrop, vis);
    setPt(lms, 24, 0.55, 0.5 + hipDrop, vis);
    setPt(lms, 25, 0.46 + kneeForward + wobble, 0.72 + hipDrop * 0.08, vis);
    setPt(lms, 26, 0.55 + kneeForward - wobble * 0.8, 0.72 + hipDrop * 0.08, vis);
    setPt(lms, 27, 0.45, 0.89, mode === 'low-confidence' ? 0.2 : vis);
    setPt(lms, 28, 0.55, 0.89, mode === 'low-confidence' ? 0.2 : vis);
    setPt(lms, 29, 0.43, 0.91, vis);
    setPt(lms, 30, 0.53, 0.91, vis);
    setPt(lms, 31, 0.49, 0.91, vis);
    setPt(lms, 32, 0.59, 0.91, vis);
  } else if (exerciseId === 'sit-up') {
    const lift = mode === 'poor' ? 0.55 * phase : phase;
    const shX = 0.28 + lift * 0.21;
    const shY = 0.72 - lift * 0.33;
    setPt(lms, 0, shX + 0.03, shY - 0.07, vis);
    setPt(lms, 11, shX, shY, vis);
    setPt(lms, 12, shX + 0.02, shY + 0.01, vis);
    setPt(lms, 13, shX + 0.06, shY + 0.05, vis);
    setPt(lms, 14, shX + 0.08, shY + 0.06, vis);
    setPt(lms, 15, shX + 0.11, shY - 0.02, vis);
    setPt(lms, 16, shX + 0.12, shY - 0.01, vis);
    setPt(lms, 23, 0.51, 0.74, vis);
    setPt(lms, 24, 0.53, 0.74, vis);
    setPt(lms, 25, 0.67, 0.56 + (mode === 'poor' ? 0.07 * phase : 0), vis);
    setPt(lms, 26, 0.69, 0.56, vis);
    setPt(lms, 27, 0.77, 0.78, vis);
    setPt(lms, 28, 0.79, 0.78, vis);
    setPt(lms, 31, 0.83, 0.78, vis);
    setPt(lms, 32, 0.85, 0.78, vis);
  } else if (exerciseId === 'deadlift') {
    const stand = phase;
    const shX = 0.64 - 0.14 * stand;
    const shY = 0.51 - 0.25 * stand;
    const hipX = 0.39 + 0.08 * stand;
    const hipY = 0.56 - 0.05 * stand;
    setPt(lms, 0, shX + 0.04, shY - 0.07, vis);
    setPt(lms, 11, shX, shY, vis);
    setPt(lms, 12, shX + 0.02, shY + 0.01, vis);
    setPt(lms, 13, shX - 0.02, shY + 0.13, vis);
    setPt(lms, 14, shX, shY + 0.13, vis);
    setPt(lms, 15, shX - 0.01, shY + 0.26, vis);
    setPt(lms, 16, shX + 0.01, shY + 0.26, vis);
    setPt(lms, 23, hipX, hipY, vis);
    setPt(lms, 24, hipX + 0.02, hipY, vis);
    setPt(lms, 25, 0.49, 0.73, vis);
    setPt(lms, 26, 0.51, 0.73, vis);
    setPt(lms, 27, 0.47, 0.9, vis);
    setPt(lms, 28, 0.49, 0.9, vis);
    setPt(lms, 31, 0.55, 0.9, vis);
    setPt(lms, 32, 0.57, 0.9, vis);
  } else if (exerciseId === 'bench-press') {
    const press = phase;
    const wristOffset = mode === 'poor' ? 0.06 : 0;
    setPt(lms, 0, 0.5, 0.28, vis);
    setPt(lms, 11, 0.38, 0.4, vis);
    setPt(lms, 12, 0.62, 0.4, vis);
    setPt(lms, 13, 0.32, 0.44 - 0.08 * press, vis);
    setPt(lms, 14, 0.68, 0.44 - 0.08 * press, vis);
    setPt(lms, 15, 0.32 - wristOffset, 0.28 - 0.12 * press, vis);
    setPt(lms, 16, 0.68, 0.28 - 0.12 * press + (mode === 'poor' ? 0.05 : 0), vis);
    setPt(lms, 23, 0.42, 0.66, vis);
    setPt(lms, 24, 0.58, 0.66, vis);
    setPt(lms, 25, 0.4, 0.82, vis);
    setPt(lms, 26, 0.6, 0.82, vis);
    setPt(lms, 27, 0.4, 0.93, vis);
    setPt(lms, 28, 0.6, 0.93, vis);
  } else if (exerciseId === 'planche-lean') {
    const lean = mode === 'poor' ? 0.04 : 0.13;
    const sag = mode === 'poor' ? 0.09 : 0.01;
    setPt(lms, 15, 0.52, 0.72, vis);
    setPt(lms, 16, 0.54, 0.72, vis);
    setPt(lms, 13, 0.52 + lean * 0.5 + (mode === 'poor' ? 0.05 : 0), 0.58, vis);
    setPt(lms, 14, 0.54 + lean * 0.5, 0.58, vis);
    setPt(lms, 11, 0.52 + lean, 0.45, vis);
    setPt(lms, 12, 0.54 + lean, 0.45, vis);
    setPt(lms, 0, 0.58 + lean, 0.4, vis);
    setPt(lms, 23, 0.38 + lean * 0.5, 0.48 + sag, vis);
    setPt(lms, 24, 0.4 + lean * 0.5, 0.48 + sag, vis);
    setPt(lms, 25, 0.27, 0.52 + sag * 0.6, vis);
    setPt(lms, 26, 0.29, 0.52 + sag * 0.6, vis);
    setPt(lms, 27, 0.16, 0.56, vis);
    setPt(lms, 28, 0.18, 0.56, vis);
  } else if (exerciseId === 'front-lever-raise') {
    const lift = phase;
    const hipY = 0.55 - 0.16 * lift + (mode === 'poor' ? 0.08 : 0);
    const ankleY = 0.78 - 0.37 * lift;
    setPt(lms, 15, 0.36, 0.16, vis);
    setPt(lms, 16, 0.38, 0.16, vis);
    setPt(lms, 13, 0.36, 0.27, vis);
    setPt(lms, 14, 0.38, 0.27, vis);
    setPt(lms, 11, 0.36, 0.39, vis);
    setPt(lms, 12, 0.38, 0.39, vis);
    setPt(lms, 0, 0.32, 0.35, vis);
    setPt(lms, 23, 0.53, hipY, vis);
    setPt(lms, 24, 0.55, hipY, vis);
    setPt(lms, 25, 0.68, (hipY + ankleY) / 2 + (mode === 'poor' ? 0.06 : 0), vis);
    setPt(lms, 26, 0.7, (hipY + ankleY) / 2 + (mode === 'poor' ? 0.06 : 0), vis);
    setPt(lms, 27, 0.82, ankleY, vis);
    setPt(lms, 28, 0.84, ankleY, vis);
  } else {
    // l-sit
    const kneeDrop = mode === 'poor' ? 0.11 : 0.01;
    setPt(lms, 0, 0.41, 0.31, vis);
    setPt(lms, 11, 0.4, 0.42, vis);
    setPt(lms, 12, 0.44, 0.42, vis);
    setPt(lms, 13, 0.41, 0.57, vis);
    setPt(lms, 14, 0.45, 0.57, vis);
    setPt(lms, 15, 0.42, 0.72, vis);
    setPt(lms, 16, 0.46, 0.72, vis);
    setPt(lms, 23, 0.41, 0.64, vis);
    setPt(lms, 24, 0.45, 0.64, vis);
    setPt(lms, 25, 0.58, 0.64 - kneeDrop * 0.5, vis);
    setPt(lms, 26, 0.62, 0.64 - kneeDrop * 0.5, vis);
    setPt(lms, 27, 0.75, 0.64 + kneeDrop, mode === 'low-confidence' ? 0.2 : vis);
    setPt(lms, 28, 0.79, 0.64 + kneeDrop, mode === 'low-confidence' ? 0.2 : vis);
    setPt(lms, 31, 0.81, 0.61 + kneeDrop, mode === 'low-confidence' ? 0.2 : vis);
    setPt(lms, 32, 0.84, 0.61 + kneeDrop, mode === 'low-confidence' ? 0.2 : vis);
  }

  return {
    timestampMs: elapsedMs,
    landmarks: lms,
    worldLandmarks: [],
    inferenceTimeMs: 4.2,
    source: 'simulated',
  };
}
