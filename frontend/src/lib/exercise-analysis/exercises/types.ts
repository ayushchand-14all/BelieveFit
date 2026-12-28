import type { NormalizedLandmark } from '../../pose/types';
import type { FeedbackCandidate, ScoreComponent } from '../scoring';
import type { RepPhase, RepRecord } from '../rep-detection';

export type SupportedExerciseId =
  | 'squat'
  | 'sit-up'
  | 'deadlift'
  | 'bench-press'
  | 'planche-lean'
  | 'front-lever-raise'
  | 'l-sit';

export type PlannedExerciseId =
  | 'push-up'
  | 'lunge'
  | 'pull-up'
  | 'shoulder-press'
  | 'plank'
  | 'calf-raise'
  | 'bicep-curl';

export type ExerciseMode = 'reps' | 'hold';

export interface ExerciseWeightConfig {
  key: string;
  label: string;
  weight: number;
}

export interface ExerciseDefinition {
  id: SupportedExerciseId;
  name: string;
  category: 'Lower Body' | 'Upper Body' | 'Core' | 'Calisthenics';
  mode: ExerciseMode;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  recommendedSets: number;
  recommendedTarget: string; // e.g. "12 reps" or "20s hold"
  cameraGuidance: string;
  cameraAngleLabel: string;
  requiredLandmarks: number[];
  confidenceThreshold: number;
  limitations: string[];
  instructions: string[];
  scoringWeights: ExerciseWeightConfig[];
  imageUrl?: string;
  imageAlt: string;
  primaryMetricLabel: string;
}

export interface AngleOverlayLabel {
  landmarkIndex: number;
  label: string;
  valueDeg: number;
  status: 'good' | 'attention' | 'alert';
}

export interface JointStatusMap {
  [landmarkIndex: number]: 'good' | 'attention' | 'alert' | 'muted';
}

export interface ExerciseFrameResult {
  exerciseId: SupportedExerciseId;
  timestampMs: number;
  isLowConfidence: boolean;
  confidence: number; // 0-1
  confidenceMessage: string | null;
  missingRegions: string[];
  formScore: number | null; // null when confidence too low!
  scoreComponents: ScoreComponent[];
  repPhase: RepPhase;
  completedRep: RepRecord | null;
  totalReps: number;
  holdDurationMs: number;
  isHolding: boolean;
  metrics: Record<string, number | string>;
  angleLabels: AngleOverlayLabel[];
  jointStatuses: JointStatusMap;
  feedbackCandidates: FeedbackCandidate[];
  limitationsActive: string[];
}

export interface ExerciseAnalyzer {
  readonly exerciseId: SupportedExerciseId;
  readonly mode: ExerciseMode;
  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult;
  reset(): void;
}
