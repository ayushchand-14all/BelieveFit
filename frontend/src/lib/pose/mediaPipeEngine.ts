import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseEngine, PoseEngineConfig, PoseEngineState, PoseFrame } from './types';

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';

const MODEL_URLS: Record<'lite' | 'full', string> = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
};

/**
 * Browser-only client-side MediaPipe Pose Landmarker engine.
 * Runs WebGL/GPU inference when available with automatic CPU/WASM fallback.
 * Raw video frames never leave the user's device.
 */
export class MediaPipePoseEngine implements PoseEngine {
  readonly name = 'MediaPipe Pose Landmarker';
  private _state: PoseEngineState = 'idle';
  private landmarker: PoseLandmarker | null = null;
  private lastFrame: PoseFrame | null = null;
  private lastTimestampMs = -1;
  private sourceType: 'mediapipe-webcam' | 'mediapipe-video' = 'mediapipe-webcam';

  get state(): PoseEngineState {
    return this._state;
  }

  setSourceType(type: 'mediapipe-webcam' | 'mediapipe-video'): void {
    this.sourceType = type;
  }

  async initialize(config: PoseEngineConfig = {}): Promise<void> {
    if (this._state === 'ready' || this._state === 'running') {
      return;
    }

    this._state = 'initializing';
    const complexity = config.modelComplexity ?? 'lite';
    const modelUrl = MODEL_URLS[complexity];
    const preferredDelegate = config.delegate ?? 'GPU';

    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

    const createWithDelegate = async (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate,
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: config.minDetectionConfidence ?? 0.5,
        minPosePresenceConfidence: config.minPresenceConfidence ?? 0.5,
        minTrackingConfidence: config.minTrackingConfidence ?? 0.5,
      });

    try {
      this.landmarker = await createWithDelegate(preferredDelegate);
      this._state = 'ready';
    } catch {
      if (preferredDelegate === 'GPU') {
        try {
          this.landmarker = await createWithDelegate('CPU');
          this._state = 'ready';
          return;
        } catch (cpuErr) {
          this._state = 'error';
          throw cpuErr;
        }
      }
      this._state = 'error';
      throw new Error('Could not initialize MediaPipe Pose Landmarker.');
    }
  }

  processFrame(
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
    timestampMs: number
  ): PoseFrame | null {
    if (!this.landmarker || (this._state !== 'ready' && this._state !== 'running')) {
      return null;
    }

    // MediaPipe requires strictly monotonically increasing timestamps in VIDEO mode.
    const safeTimestamp =
      timestampMs <= this.lastTimestampMs ? this.lastTimestampMs + 1 : Math.round(timestampMs);
    this.lastTimestampMs = safeTimestamp;

    this._state = 'running';
    const start = performance.now();
    const result = this.landmarker.detectForVideo(source, safeTimestamp);
    const inferenceTimeMs = performance.now() - start;

    if (!result.landmarks || result.landmarks.length === 0) {
      this.lastFrame = null;
      return null;
    }

    const frame: PoseFrame = {
      timestampMs: safeTimestamp,
      landmarks: result.landmarks[0].map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility ?? 1,
        presence: 1,
      })),
      worldLandmarks: (result.worldLandmarks?.[0] ?? []).map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility ?? 1,
        presence: 1,
      })),
      inferenceTimeMs,
      source: this.sourceType,
    };

    this.lastFrame = frame;
    return frame;
  }

  getLandmarks(): PoseFrame | null {
    return this.lastFrame;
  }

  dispose(): void {
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore close errors during teardown
      }
      this.landmarker = null;
    }
    this.lastFrame = null;
    this.lastTimestampMs = -1;
    this._state = 'disposed';
  }
}
