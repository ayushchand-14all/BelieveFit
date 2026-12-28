export type RepPhase = 'READY' | 'DESCENDING' | 'BOTTOM' | 'ASCENDING' | 'COMPLETE';

export interface RepRecord {
  repNumber: number;
  startTimeMs: number;
  bottomTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  minMetric: number;
  maxMetric: number;
  repScore: number; // 0-100
  confidence: number; // 0-1
  feedback: string[];
  feedbackCodes: string[];
  valid: boolean;
}

export interface RepDetectorConfig {
  /** 'decrease-then-increase' (e.g. squat knee angle 170->90->170) or 'increase-then-decrease' (e.g. sit-up torso flexion) */
  direction: 'decrease-then-increase' | 'increase-then-decrease';
  /** Angle/metric value near starting resting position */
  startThreshold: number;
  /** Threshold that confirms movement has begun away from rest */
  descendTriggerThreshold: number;
  /** Threshold required to confirm reaching the target bottom/peak phase */
  targetThreshold: number;
  /** Minimum rep duration (ms) to reject camera jitter and bounce artifacts */
  minRepDurationMs?: number;
  /** Minimum frames held inside a phase before advancing */
  minPhaseHoldFrames?: number;
  /** Minimum confidence required to advance rep state */
  minConfidence?: number;
}

export interface RepUpdateInput {
  metric: number;
  timestampMs: number;
  confidence: number;
  frameValid: boolean;
}

export interface RepTransitionResult {
  phase: RepPhase;
  completedRep: boolean;
  startTimeMs: number | null;
  bottomTimeMs: number | null;
  endTimeMs: number | null;
  minMetric: number;
  maxMetric: number;
  peakMetricAtBottom: number;
}

/**
 * Reusable state-machine based repetition detector:
 * READY -> DESCENDING -> BOTTOM -> ASCENDING -> COMPLETE (-> READY)
 */
export class RepStateMachine {
  private config: RepDetectorConfig;
  private phase: RepPhase = 'READY';
  private startTimeMs: number | null = null;
  private bottomTimeMs: number | null = null;
  private minMetric = Infinity;
  private maxMetric = -Infinity;
  private peakMetric = 0;
  private phaseHoldFrames = 0;
  private repCount = 0;

  constructor(config: RepDetectorConfig) {
    this.config = {
      minRepDurationMs: 650,
      minPhaseHoldFrames: 2,
      minConfidence: 0.6,
      ...config,
    };
  }

  get currentPhase(): RepPhase {
    return this.phase;
  }

  get totalReps(): number {
    return this.repCount;
  }

  reset(): void {
    this.phase = 'READY';
    this.startTimeMs = null;
    this.bottomTimeMs = null;
    this.minMetric = Infinity;
    this.maxMetric = -Infinity;
    this.peakMetric = 0;
    this.phaseHoldFrames = 0;
    this.repCount = 0;
  }

  update(input: RepUpdateInput): RepTransitionResult {
    const { metric, timestampMs, confidence, frameValid } = input;
    const minConf = this.config.minConfidence ?? 0.6;
    const minHold = this.config.minPhaseHoldFrames ?? 2;
    const minDuration = this.config.minRepDurationMs ?? 650;

    // Do not advance or trigger false reps when landmarks are unreliable
    if (!frameValid || confidence < minConf) {
      return this.snapshot(false, null);
    }

    const isDecreaseFirst = this.config.direction === 'decrease-then-increase';
    const hasStartedMoving = isDecreaseFirst
      ? metric < this.config.descendTriggerThreshold
      : metric > this.config.descendTriggerThreshold;
    const reachedTarget = isDecreaseFirst
      ? metric <= this.config.targetThreshold
      : metric >= this.config.targetThreshold;
    const returnedToStart = isDecreaseFirst
      ? metric >= this.config.startThreshold
      : metric <= this.config.startThreshold;

    if (this.phase === 'COMPLETE') {
      this.phase = 'READY';
    }

    switch (this.phase) {
      case 'READY': {
        if (hasStartedMoving) {
          this.phaseHoldFrames += 1;
          if (this.phaseHoldFrames >= minHold) {
            this.phase = 'DESCENDING';
            this.startTimeMs = timestampMs;
            this.bottomTimeMs = timestampMs;
            this.minMetric = metric;
            this.maxMetric = metric;
            this.peakMetric = metric;
            this.phaseHoldFrames = 0;
          }
        } else {
          this.phaseHoldFrames = 0;
        }
        break;
      }

      case 'DESCENDING': {
        this.minMetric = Math.min(this.minMetric, metric);
        this.maxMetric = Math.max(this.maxMetric, metric);

        const isDeeper = isDecreaseFirst ? metric < this.peakMetric : metric > this.peakMetric;
        if (isDeeper) {
          this.peakMetric = metric;
          this.bottomTimeMs = timestampMs;
        }

        if (reachedTarget) {
          this.phaseHoldFrames += 1;
          if (this.phaseHoldFrames >= minHold) {
            this.phase = 'BOTTOM';
            this.phaseHoldFrames = 0;
          }
        } else if (returnedToStart) {
          // Aborted partial movement before hitting target — reset without counting
          this.abortPartialRep();
        } else {
          this.phaseHoldFrames = 0;
        }
        break;
      }

      case 'BOTTOM': {
        this.minMetric = Math.min(this.minMetric, metric);
        this.maxMetric = Math.max(this.maxMetric, metric);

        const isDeeper = isDecreaseFirst ? metric < this.peakMetric : metric > this.peakMetric;
        if (isDeeper) {
          this.peakMetric = metric;
          this.bottomTimeMs = timestampMs;
        }

        const movingBack = isDecreaseFirst
          ? metric > this.config.targetThreshold + 8
          : metric < this.config.targetThreshold - 8;
        const decisiveExit = isDecreaseFirst
          ? metric > this.config.targetThreshold + 16
          : metric < this.config.targetThreshold - 16;

        if (decisiveExit) {
          this.phase = 'ASCENDING';
          this.phaseHoldFrames = 0;
        } else if (movingBack) {
          this.phaseHoldFrames += 1;
          if (this.phaseHoldFrames >= minHold) {
            this.phase = 'ASCENDING';
            this.phaseHoldFrames = 0;
          }
        } else {
          this.phaseHoldFrames = 0;
        }
        break;
      }

      case 'ASCENDING': {
        this.minMetric = Math.min(this.minMetric, metric);
        this.maxMetric = Math.max(this.maxMetric, metric);

        if (returnedToStart) {
          this.phaseHoldFrames += 1;
          if (this.phaseHoldFrames >= minHold) {
            const elapsed = this.startTimeMs !== null ? timestampMs - this.startTimeMs : 0;
            if (elapsed >= minDuration) {
              const snap = this.snapshot(true, timestampMs);
              this.repCount += 1;
              this.phase = 'COMPLETE';
              this.phaseHoldFrames = 0;
              return snap;
            }
            // Too fast — likely jitter spike, abort safely
            this.abortPartialRep();
          }
        } else {
          this.phaseHoldFrames = 0;
        }
        break;
      }
    }

    return this.snapshot(false, null);
  }

  private abortPartialRep(): void {
    this.phase = 'READY';
    this.startTimeMs = null;
    this.bottomTimeMs = null;
    this.minMetric = Infinity;
    this.maxMetric = -Infinity;
    this.peakMetric = 0;
    this.phaseHoldFrames = 0;
  }

  private snapshot(completedRep: boolean, endTimeMs: number | null): RepTransitionResult {
    return {
      phase: this.phase,
      completedRep,
      startTimeMs: this.startTimeMs,
      bottomTimeMs: this.bottomTimeMs,
      endTimeMs,
      minMetric: this.minMetric === Infinity ? 0 : this.minMetric,
      maxMetric: this.maxMetric === -Infinity ? 0 : this.maxMetric,
      peakMetricAtBottom: this.peakMetric,
    };
  }
}
