export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  presence?: number;
}

export interface WorldLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  presence?: number;
}

export interface PoseFrame {
  timestampMs: number;
  landmarks: NormalizedLandmark[];
  worldLandmarks: WorldLandmark[];
  inferenceTimeMs?: number;
  source: 'mediapipe-webcam' | 'mediapipe-video' | 'simulated';
}

export type PoseEngineState = 'idle' | 'initializing' | 'ready' | 'running' | 'error' | 'disposed';

export interface PoseEngineConfig {
  modelComplexity?: 'lite' | 'full';
  delegate?: 'GPU' | 'CPU';
  minDetectionConfidence?: number;
  minPresenceConfidence?: number;
  minTrackingConfidence?: number;
}

/**
 * Abstraction layer for pose estimation engines.
 * Primary implementation uses @mediapipe/tasks-vision PoseLandmarker.
 * Future implementations can plug in MoveNet or a custom BelieveFit model.
 */
export interface PoseEngine {
  readonly name: string;
  readonly state: PoseEngineState;
  initialize(config?: PoseEngineConfig): Promise<void>;
  processFrame(
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
    timestampMs: number
  ): PoseFrame | null;
  getLandmarks(): PoseFrame | null;
  dispose(): void;
}

/** Standard 33-point MediaPipe Pose Landmarker indices */
export const POSE_LANDMARKS = {
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

export const SKELETON_CONNECTIONS: ReadonlyArray<[number, number]> = [
  // Torso
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  // Left arm
  [11, 13],
  [13, 15],
  [15, 17],
  [15, 19],
  [15, 21],
  // Right arm
  [12, 14],
  [14, 16],
  [16, 18],
  [16, 20],
  [16, 22],
  // Left leg
  [23, 25],
  [25, 27],
  [27, 29],
  [27, 31],
  [29, 31],
  // Right leg
  [24, 26],
  [26, 28],
  [28, 30],
  [28, 32],
  [30, 32],
  // Head reference
  [0, 11],
  [0, 12],
];

export const LANDMARK_REGION_NAMES: Record<number, string> = {
  0: 'head',
  11: 'left shoulder',
  12: 'right shoulder',
  13: 'left elbow',
  14: 'right elbow',
  15: 'left wrist',
  16: 'right wrist',
  23: 'left hip',
  24: 'right hip',
  25: 'left knee',
  26: 'right knee',
  27: 'left ankle',
  28: 'right ankle',
  29: 'left heel',
  30: 'right heel',
  31: 'left foot',
  32: 'right foot',
};
