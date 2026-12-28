import type { NormalizedLandmark } from '../../pose/types';
import type { SupportedExerciseId } from './types';

/**
 * Future ML extension boundary.
 * BelieveFit is architected so models such as Temporal CNN, LSTM/GRU,
 * Graph Convolutional Networks (GCN), or Transformer pose classifiers
 * can plug in alongside or in place of rule-based analyzers without
 * modifying camera capture, PoseEngine, routing, or UI components.
 *
 * Pipeline modes:
 *   Pose -> Features -> Rules (current MVP)
 *   Pose -> Features -> ML Model (future)
 *   Pose -> Features -> Hybrid Rules + ML (future)
 */
export interface PoseFeatureSequence {
  exerciseId: SupportedExerciseId;
  timestampsMs: number[];
  frames: NormalizedLandmark[][];
  engineeredAngles: Record<string, number[]>;
}

export interface MLClassificationOutput {
  modelId: string;
  modelVersion: string;
  predictedScore: number; // 0-100
  confidence: number; // 0-1
  detectedFaultCodes: string[];
  /** Must remain documented against subject-level validation splits before production use. */
  datasetLicenseId?: string;
}

export interface ExerciseMLModel {
  readonly modelType: 'temporal-cnn' | 'lstm' | 'gru' | 'gcn' | 'transformer' | 'hybrid';
  readonly isLoaded: boolean;
  load(): Promise<void>;
  predict(sequence: PoseFeatureSequence): Promise<MLClassificationOutput | null>;
  dispose(): void;
}

export interface DatasetMetadataRecord {
  id: string;
  name: string;
  commercialUseAllowed: boolean;
  licenseName: string;
  subjectSplitVerified: boolean;
  notes: string;
}
