import type { NormalizedLandmark } from '../../pose/types';

export type SmoothingMode = 'ema' | 'moving-average' | 'low-pass';

export interface SmootherConfig {
  mode?: SmoothingMode;
  /** Smoothing factor (0.05 = very smooth / slow, 0.9 = very responsive / raw). Default 0.35 */
  alpha?: number;
  /** Window size for moving average mode. Default 4 */
  windowSize?: number;
  /** Reject extreme single-frame teleportation spikes unless persistent. Default 0.25 normalized units */
  maxJumpThreshold?: number;
}

/**
 * Temporal landmark smoother that prevents camera jitter from producing
 * fake repetitions, unstable angles, or flickering feedback cues.
 */
export class LandmarkSmoother {
  private mode: SmoothingMode;
  private alpha: number;
  private windowSize: number;
  private maxJumpThreshold: number;
  private previousFrame: NormalizedLandmark[] | null = null;
  private history: NormalizedLandmark[][] = [];
  private jumpCounters: number[] = [];

  constructor(config: SmootherConfig = {}) {
    this.mode = config.mode ?? 'ema';
    this.alpha = Math.min(0.95, Math.max(0.05, config.alpha ?? 0.35));
    this.windowSize = Math.max(2, Math.min(12, config.windowSize ?? 4));
    this.maxJumpThreshold = config.maxJumpThreshold ?? 0.28;
  }

  configure(config: SmootherConfig): void {
    if (config.mode) this.mode = config.mode;
    if (config.alpha !== undefined) {
      this.alpha = Math.min(0.95, Math.max(0.05, config.alpha));
    }
    if (config.windowSize !== undefined) {
      this.windowSize = Math.max(2, Math.min(12, config.windowSize));
    }
    if (config.maxJumpThreshold !== undefined) {
      this.maxJumpThreshold = config.maxJumpThreshold;
    }
  }

  reset(): void {
    this.previousFrame = null;
    this.history = [];
    this.jumpCounters = [];
  }

  smooth(landmarks: NormalizedLandmark[]): NormalizedLandmark[] {
    if (!landmarks.length) {
      return [];
    }

    if (!this.previousFrame || this.previousFrame.length !== landmarks.length) {
      const copy = landmarks.map((lm) => ({ ...lm }));
      this.previousFrame = copy;
      this.history = [copy];
      this.jumpCounters = new Array(landmarks.length).fill(0);
      return copy;
    }

    if (this.mode === 'moving-average') {
      const sanitized = this.applyJumpGuard(landmarks);
      this.history.push(sanitized);
      if (this.history.length > this.windowSize) {
        this.history.shift();
      }
      const out: NormalizedLandmark[] = [];
      for (let i = 0; i < sanitized.length; i += 1) {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let sv = 0;
        const n = this.history.length;
        for (let h = 0; h < n; h += 1) {
          const lm = this.history[h][i];
          sx += lm.x;
          sy += lm.y;
          sz += lm.z;
          sv += lm.visibility ?? 1;
        }
        out.push({
          x: sx / n,
          y: sy / n,
          z: sz / n,
          visibility: sv / n,
          presence: sanitized[i].presence ?? 1,
        });
      }
      this.previousFrame = out;
      return out;
    }

    // EMA and simple first-order low-pass filter share the recursive blend equation.
    // Low-pass dynamically reduces alpha slightly on low-visibility landmarks to suppress jitter.
    const out: NormalizedLandmark[] = [];
    for (let i = 0; i < landmarks.length; i += 1) {
      const curr = landmarks[i];
      const prev = this.previousFrame[i];
      const vis = curr.visibility ?? 1;
      const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);

      let effectiveCurr = curr;
      if (dist > this.maxJumpThreshold && vis < 0.75) {
        this.jumpCounters[i] = (this.jumpCounters[i] ?? 0) + 1;
        if (this.jumpCounters[i] < 3) {
          effectiveCurr = prev;
        } else {
          this.jumpCounters[i] = 0;
        }
      } else {
        this.jumpCounters[i] = 0;
      }

      const adaptiveAlpha =
        this.mode === 'low-pass' ? this.alpha * Math.max(0.3, Math.min(1, vis)) : this.alpha;

      out.push({
        x: prev.x + adaptiveAlpha * (effectiveCurr.x - prev.x),
        y: prev.y + adaptiveAlpha * (effectiveCurr.y - prev.y),
        z: prev.z + adaptiveAlpha * (effectiveCurr.z - prev.z),
        visibility: (prev.visibility ?? 1) + adaptiveAlpha * (vis - (prev.visibility ?? 1)),
        presence: curr.presence ?? 1,
      });
    }

    this.previousFrame = out;
    return out;
  }

  private applyJumpGuard(landmarks: NormalizedLandmark[]): NormalizedLandmark[] {
    if (!this.previousFrame) {
      return landmarks.map((lm) => ({ ...lm }));
    }
    return landmarks.map((curr, i) => {
      const prev = this.previousFrame![i];
      const vis = curr.visibility ?? 1;
      const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
      if (dist > this.maxJumpThreshold && vis < 0.75) {
        this.jumpCounters[i] = (this.jumpCounters[i] ?? 0) + 1;
        if (this.jumpCounters[i] < 3) {
          return { ...prev };
        }
        this.jumpCounters[i] = 0;
      } else {
        this.jumpCounters[i] = 0;
      }
      return { ...curr };
    });
  }
}
