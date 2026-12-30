import type { PoseFrame } from '../pose/types';
import { createExerciseAnalyzer } from './exercises/analyzers';
import type { ExerciseAnalyzer, ExerciseFrameResult, SupportedExerciseId } from './exercises/types';
import type { RepRecord } from './rep-detection';
import { FeedbackDebouncer, type ActiveFeedbackItem } from './scoring';
import { LandmarkSmoother, type SmoothingMode } from './smoothing';
import type { TimelineEvent } from '../coaching/timelineSync';

export interface SessionSummary {
  exerciseId: SupportedExerciseId;
  completedAt: string;
  durationMs: number;
  totalReps: number;
  completedReps: number;
  holdDurationMs: number;
  averageFormScore: number | null;
  bestRepScore: number | null;
  averageConfidence: number; // 0-1
  lowConfidenceFrames: number;
  dominantFeedback: string;
  reps: RepRecord[];
  timelineEvents?: TimelineEvent[];
}

export interface ControllerFrameSnapshot {
  result: ExerciseFrameResult;
  activeFeedback: ActiveFeedbackItem[];
  reps: RepRecord[];
  averageScore: number | null;
  bestRepScore: number | null;
  smoothedLandmarks: PoseFrame['landmarks'];
}

/**
 * Decoupled session controller connecting:
 *   PoseFrame -> LandmarkSmoother -> ExerciseAnalyzer -> FeedbackDebouncer -> SessionSummary
 *
 * Keeps high-frequency per-frame state outside React so the UI only re-renders on a throttled cadence.
 */
export class ExerciseAnalysisController {
  readonly exerciseId: SupportedExerciseId;
  private smoother: LandmarkSmoother;
  private analyzer: ExerciseAnalyzer;
  private debouncer: FeedbackDebouncer;
  private reps: RepRecord[] = [];
  private validScores: number[] = [];
  private confidences: number[] = [];
  private lowConfidenceFrames = 0;
  private feedbackFrequency = new Map<string, number>();
  private sessionStartMs: number | null = null;
  private lastTimestampMs = 0;

  constructor(
    exerciseId: SupportedExerciseId,
    options?: { smoothingMode?: SmoothingMode; smoothingAlpha?: number }
  ) {
    this.exerciseId = exerciseId;
    this.smoother = new LandmarkSmoother({
      mode: options?.smoothingMode ?? 'low-pass',
      alpha: options?.smoothingAlpha ?? 0.38,
    });
    this.analyzer = createExerciseAnalyzer(exerciseId);
    this.debouncer = new FeedbackDebouncer(380, 900);
  }

  configureSmoothing(mode: SmoothingMode, alpha: number): void {
    this.smoother.configure({ mode, alpha });
  }

  reset(): void {
    this.smoother.reset();
    this.analyzer.reset();
    this.debouncer.reset();
    this.reps = [];
    this.validScores = [];
    this.confidences = [];
    this.lowConfidenceFrames = 0;
    this.feedbackFrequency.clear();
    this.sessionStartMs = null;
    this.lastTimestampMs = 0;
  }

  processPoseFrame(frame: PoseFrame): ControllerFrameSnapshot {
    if (this.sessionStartMs === null) {
      this.sessionStartMs = frame.timestampMs;
    }
    this.lastTimestampMs = frame.timestampMs;

    const smoothed = this.smoother.smooth(frame.landmarks);
    const result = this.analyzer.analyze(smoothed, frame.timestampMs);

    this.confidences.push(result.confidence);
    if (result.isLowConfidence) {
      this.lowConfidenceFrames += 1;
    } else if (result.formScore !== null) {
      this.validScores.push(result.formScore);
    }

    if (result.completedRep) {
      this.reps.push(result.completedRep);
    }

    const activeFeedback = this.debouncer.update(result.feedbackCandidates, frame.timestampMs);
    if (!result.isLowConfidence) {
      for (const item of activeFeedback) {
        if (item.severity !== 'info' && item.code !== 'camera-position') {
          this.feedbackFrequency.set(
            item.message,
            (this.feedbackFrequency.get(item.message) ?? 0) + 1
          );
        }
      }
    }

    return {
      result,
      activeFeedback,
      reps: [...this.reps],
      averageScore: this.computeAverageScore(),
      bestRepScore: this.computeBestRepScore(),
      smoothedLandmarks: smoothed,
    };
  }

  buildSummary(): SessionSummary {
    const durationMs =
      this.sessionStartMs !== null ? Math.max(0, this.lastTimestampMs - this.sessionStartMs) : 0;

    let dominantFeedback = 'Consistent movement alignment across the session.';
    let topCount = 0;
    for (const [msg, count] of this.feedbackFrequency.entries()) {
      if (count > topCount) {
        topCount = count;
        dominantFeedback = msg;
      }
    }

    const avgConf =
      this.confidences.length > 0
        ? this.confidences.reduce((a, b) => a + b, 0) / this.confidences.length
        : 0;

    const holdMs = this.reps.length === 0 && this.analyzer.mode === 'hold' ? durationMs : 0;

    return {
      exerciseId: this.exerciseId,
      completedAt: new Date().toISOString(),
      durationMs,
      totalReps: this.reps.length,
      completedReps: this.reps.length,
      holdDurationMs: holdMs,
      averageFormScore: this.computeAverageScore(),
      bestRepScore: this.computeBestRepScore(),
      averageConfidence: avgConf,
      lowConfidenceFrames: this.lowConfidenceFrames,
      dominantFeedback,
      reps: [...this.reps],
    };
  }

  private computeAverageScore(): number | null {
    if (this.reps.length > 0) {
      return Math.round(this.reps.reduce((acc, r) => acc + r.repScore, 0) / this.reps.length);
    }
    if (this.validScores.length > 0) {
      return Math.round(this.validScores.reduce((a, b) => a + b, 0) / this.validScores.length);
    }
    return null;
  }

  private computeBestRepScore(): number | null {
    if (this.reps.length > 0) {
      return Math.max(...this.reps.map((r) => r.repScore));
    }
    if (this.validScores.length > 0) {
      return Math.max(...this.validScores);
    }
    return null;
  }
}
