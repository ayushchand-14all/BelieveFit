import { POSE_LANDMARKS, type NormalizedLandmark } from '../../pose/types';
import {
  calculateAlignment,
  calculateAngle,
  calculateHorizontalDeviation,
  calculateVerticalDeviation,
  checkRequiredLandmarks,
  clamp,
  midpoint,
  normalizeScore,
  pickDominantSide,
} from '../geometry';
import { RepStateMachine, type RepRecord } from '../rep-detection';
import { computeWeightedScore, type FeedbackCandidate, type ScoreComponent } from '../scoring';
import { EXERCISE_REGISTRY } from './registry';
import type {
  AngleOverlayLabel,
  ExerciseAnalyzer,
  ExerciseFrameResult,
  JointStatusMap,
  SupportedExerciseId,
} from './types';

abstract class BaseExerciseAnalyzer implements ExerciseAnalyzer {
  abstract readonly exerciseId: SupportedExerciseId;
  protected repMachine: RepStateMachine | null = null;
  protected repCount = 0;
  protected holdStartMs: number | null = null;
  protected totalHoldMs = 0;
  protected lastTimestampMs: number | null = null;
  protected minPrimaryInRep = 180;
  protected maxPrimaryInRep = 0;
  protected repScoreSamples: number[] = [];
  protected repFeedbackMap = new Map<string, string>();
  protected prevTorsoAngle: number | null = null;
  protected torsoAnglesInRep: number[] = [];

  get mode() {
    return EXERCISE_REGISTRY[this.exerciseId].mode;
  }

  abstract analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult;

  reset(): void {
    this.repMachine?.reset();
    this.repCount = 0;
    this.holdStartMs = null;
    this.totalHoldMs = 0;
    this.lastTimestampMs = null;
    this.minPrimaryInRep = 180;
    this.maxPrimaryInRep = 0;
    this.repScoreSamples = [];
    this.repFeedbackMap.clear();
    this.prevTorsoAngle = null;
    this.torsoAnglesInRep = [];
  }

  protected lowConfidenceResult(
    timestampMs: number,
    confidence: number,
    message: string,
    missingRegions: string[],
    missingIndices: number[],
    limitationsActive: string[] = []
  ): ExerciseFrameResult {
    const jointStatuses: JointStatusMap = {};
    for (const idx of missingIndices) {
      jointStatuses[idx] = 'alert';
    }
    this.holdStartMs = null;
    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: true,
      confidence,
      confidenceMessage: message,
      missingRegions,
      formScore: null,
      scoreComponents: [],
      repPhase: this.repMachine?.currentPhase ?? 'READY',
      completedRep: null,
      totalReps: this.repCount,
      holdDurationMs: this.totalHoldMs,
      isHolding: false,
      metrics: {},
      angleLabels: [],
      jointStatuses,
      feedbackCandidates: [
        {
          code: 'camera-position',
          message,
          severity: 'alert',
        },
      ],
      limitationsActive,
    };
  }

  protected finalizeRepIfCompleted(
    completed: boolean,
    startTimeMs: number | null,
    bottomTimeMs: number | null,
    endTimeMs: number | null,
    fallbackScore: number,
    confidence: number,
    minMetric: number,
    maxMetric: number
  ): RepRecord | null {
    if (!completed || startTimeMs === null || endTimeMs === null) {
      return null;
    }
    this.repCount += 1;
    const avgScore =
      this.repScoreSamples.length > 0
        ? Math.round(
            this.repScoreSamples.reduce((a, b) => a + b, 0) / this.repScoreSamples.length
          )
        : fallbackScore;
    const record: RepRecord = {
      repNumber: this.repCount,
      startTimeMs,
      bottomTimeMs: bottomTimeMs ?? Math.round((startTimeMs + endTimeMs) / 2),
      endTimeMs,
      durationMs: Math.max(0, endTimeMs - startTimeMs),
      minMetric: Math.round(minMetric),
      maxMetric: Math.round(maxMetric),
      repScore: clamp(avgScore, 0, 100),
      confidence,
      feedback: Array.from(this.repFeedbackMap.values()).slice(0, 3),
      feedbackCodes: Array.from(this.repFeedbackMap.keys()).slice(0, 3),
      valid: true,
    };
    this.repScoreSamples = [];
    this.repFeedbackMap.clear();
    this.torsoAnglesInRep = [];
    this.minPrimaryInRep = 180;
    this.maxPrimaryInRep = 0;
    return record;
  }

  protected updateHoldTimer(isHoldingNow: boolean, timestampMs: number): void {
    if (isHoldingNow) {
      if (this.holdStartMs === null) {
        this.holdStartMs = timestampMs;
      } else if (this.lastTimestampMs !== null) {
        const dt = Math.max(0, timestampMs - this.lastTimestampMs);
        if (dt < 500) {
          this.totalHoldMs += dt;
        }
      }
    } else {
      this.holdStartMs = null;
    }
    this.lastTimestampMs = timestampMs;
  }
}

/* -------------------------------------------------------------------------- */
/* 1. SQUAT ANALYZER                                                          */
/* -------------------------------------------------------------------------- */
export class SquatAnalyzer extends BaseExerciseAnalyzer {
  readonly exerciseId = 'squat' as const;

  constructor() {
    super();
    this.repMachine = new RepStateMachine({
      direction: 'decrease-then-increase',
      startThreshold: 158,
      descendTriggerThreshold: 148,
      targetThreshold: 112,
      minRepDurationMs: 750,
      minPhaseHoldFrames: 2,
      minConfidence: 0.62,
    });
  }

  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult {
    const def = EXERCISE_REGISTRY[this.exerciseId];
    const quality = checkRequiredLandmarks(
      landmarks,
      def.requiredLandmarks,
      0.5,
      def.confidenceThreshold
    );
    if (!quality.isValid) {
      return this.lowConfidenceResult(
        timestampMs,
        quality.confidence,
        quality.message ?? 'Camera position needs adjustment.',
        quality.missingRegions,
        quality.missingIndices
      );
    }

    const lShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const lHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const lKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const lAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];

    const leftKneeAngle = calculateAngle(lHip, lKnee, lAnkle);
    const rightKneeAngle = calculateAngle(rHip, rKnee, rAnkle);
    const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

    const midShoulder = midpoint(lShoulder, rShoulder);
    const midHip = midpoint(lHip, rHip);
    const torsoDeviation = calculateVerticalDeviation(midHip, midShoulder);

    const side = pickDominantSide(landmarks);
    const hipPt = side === 'left' ? lHip : rHip;
    const kneePt = side === 'left' ? lKnee : rKnee;
    const anklePt = side === 'left' ? lAnkle : rAnkle;

    const transition = this.repMachine!.update({
      metric: avgKneeAngle,
      timestampMs,
      confidence: quality.confidence,
      frameValid: true,
    });

    if (transition.phase !== 'READY') {
      this.minPrimaryInRep = Math.min(this.minPrimaryInRep, avgKneeAngle);
      this.torsoAnglesInRep.push(torsoDeviation);
    }

    const depthScore =
      transition.phase === 'READY'
        ? 88
        : normalizeScore(
            transition.phase === 'BOTTOM' || transition.phase === 'ASCENDING'
              ? this.minPrimaryInRep
              : avgKneeAngle,
            92,
            145,
            true
          );

    const kneeDiff = Math.abs(leftKneeAngle - rightKneeAngle);
    const symmetryScore = normalizeScore(kneeDiff, 5, 28, true);

    const shoulderWidth = Math.abs(lShoulder.x - rShoulder.x) || 0.01;
    const kneeWidth = Math.abs(lKnee.x - rKnee.x);
    const ankleWidth = Math.abs(lAnkle.x - rAnkle.x);
    const kneeTrackingRatio =
      shoulderWidth > 0.06 ? kneeWidth / Math.max(ankleWidth, 0.04) : 1;
    const kneeTrackingScore =
      shoulderWidth > 0.06
        ? normalizeScore(Math.abs(1 - Math.min(kneeTrackingRatio, 1.15)), 0.08, 0.35, true)
        : 85;

    const torsoSpread =
      this.torsoAnglesInRep.length > 4
        ? Math.max(...this.torsoAnglesInRep) - Math.min(...this.torsoAnglesInRep)
        : torsoDeviation * 0.4;
    const torsoScore = normalizeScore(Math.max(torsoDeviation, torsoSpread + 12), 28, 62, true);
    const completenessScore =
      transition.phase === 'BOTTOM' || transition.completedRep
        ? normalizeScore(this.minPrimaryInRep, 95, 130, true)
        : avgKneeAngle > 152
          ? 88
          : normalizeScore(avgKneeAngle, 95, 150, true);

    const scoreComponents: ScoreComponent[] = [
      { key: 'depth', label: 'Depth', weight: 30, score: Math.round(depthScore) },
      { key: 'kneeTracking', label: 'Knee Tracking', weight: 20, score: Math.round(kneeTrackingScore) },
      { key: 'torso', label: 'Torso Stability', weight: 20, score: Math.round(torsoScore) },
      { key: 'symmetry', label: 'Symmetry', weight: 15, score: Math.round(symmetryScore) },
      { key: 'completeness', label: 'Rep Completeness', weight: 15, score: Math.round(completenessScore) },
    ];
    const formScore = computeWeightedScore(scoreComponents);

    const feedbackCandidates: FeedbackCandidate[] = [];
    if (transition.phase === 'ASCENDING' && this.minPrimaryInRep > 108) {
      const msg = 'Try reaching a slightly deeper position.';
      feedbackCandidates.push({ code: 'squat-depth', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('squat-depth', msg);
    }
    if (symmetryScore < 68) {
      const msg = 'Your left and right knee movement looks asymmetric.';
      feedbackCandidates.push({ code: 'squat-symmetry', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('squat-symmetry', msg);
    }
    if (torsoScore < 68) {
      const msg = 'Your torso angle changed significantly during this rep.';
      feedbackCandidates.push({ code: 'squat-torso', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('squat-torso', msg);
    }
    if (kneeTrackingScore < 65) {
      const msg = 'Keep your knees tracking over your feet.';
      feedbackCandidates.push({ code: 'squat-knees', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('squat-knees', msg);
    }
    if (feedbackCandidates.length === 0) {
      feedbackCandidates.push({
        code: 'squat-good',
        message: 'Consistent depth and torso balance.',
        severity: 'info',
      });
    }

    if (transition.phase !== 'READY') {
      this.repScoreSamples.push(formScore);
    }

    const completedRep = this.finalizeRepIfCompleted(
      transition.completedRep,
      transition.startTimeMs,
      transition.bottomTimeMs,
      transition.endTimeMs,
      formScore,
      quality.confidence,
      transition.minMetric,
      transition.maxMetric
    );

    const kneeStatus = depthScore >= 72 && symmetryScore >= 68 ? 'good' : 'attention';
    const torsoStatus = torsoScore >= 68 ? 'good' : 'attention';

    const jointStatuses: JointStatusMap = {
      [POSE_LANDMARKS.LEFT_SHOULDER]: torsoStatus,
      [POSE_LANDMARKS.RIGHT_SHOULDER]: torsoStatus,
      [POSE_LANDMARKS.LEFT_HIP]: torsoStatus,
      [POSE_LANDMARKS.RIGHT_HIP]: torsoStatus,
      [POSE_LANDMARKS.LEFT_KNEE]: kneeStatus,
      [POSE_LANDMARKS.RIGHT_KNEE]: kneeStatus,
      [POSE_LANDMARKS.LEFT_ANKLE]: 'good',
      [POSE_LANDMARKS.RIGHT_ANKLE]: 'good',
    };

    const angleLabels: AngleOverlayLabel[] = [
      {
        landmarkIndex: side === 'left' ? POSE_LANDMARKS.LEFT_KNEE : POSE_LANDMARKS.RIGHT_KNEE,
        label: 'Knee',
        valueDeg: Math.round(calculateAngle(hipPt, kneePt, anklePt)),
        status: kneeStatus,
      },
      {
        landmarkIndex: side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP,
        label: 'Torso',
        valueDeg: Math.round(torsoDeviation),
        status: torsoStatus,
      },
    ];

    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: false,
      confidence: quality.confidence,
      confidenceMessage: null,
      missingRegions: [],
      formScore,
      scoreComponents,
      repPhase: transition.phase,
      completedRep,
      totalReps: this.repCount,
      holdDurationMs: 0,
      isHolding: false,
      metrics: {
        'Knee Angle': `${Math.round(avgKneeAngle)}°`,
        'Torso Lean': `${Math.round(torsoDeviation)}°`,
        Symmetry: `${Math.round(symmetryScore)}%`,
      },
      angleLabels,
      jointStatuses,
      feedbackCandidates,
      limitationsActive: [],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 2. SIT-UP ANALYZER                                                         */
/* -------------------------------------------------------------------------- */
export class SitUpAnalyzer extends BaseExerciseAnalyzer {
  readonly exerciseId = 'sit-up' as const;

  constructor() {
    super();
    this.repMachine = new RepStateMachine({
      direction: 'decrease-then-increase',
      startThreshold: 122,
      descendTriggerThreshold: 112,
      targetThreshold: 72,
      minRepDurationMs: 850,
      minPhaseHoldFrames: 2,
      minConfidence: 0.62,
    });
  }

  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult {
    const def = EXERCISE_REGISTRY[this.exerciseId];
    const quality = checkRequiredLandmarks(
      landmarks,
      def.requiredLandmarks,
      0.5,
      def.confidenceThreshold
    );
    if (!quality.isValid) {
      return this.lowConfidenceResult(
        timestampMs,
        quality.confidence,
        quality.message ?? 'Keep your full body visible in side view.',
        quality.missingRegions,
        quality.missingIndices
      );
    }

    const side = pickDominantSide(landmarks);
    const shoulder = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_SHOULDER : POSE_LANDMARKS.RIGHT_SHOULDER];
    const hip = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP];
    const knee = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_KNEE : POSE_LANDMARKS.RIGHT_KNEE];

    const hipAngle = calculateAngle(shoulder, hip, knee);
    const dtS =
      this.lastTimestampMs !== null ? Math.max(0.016, (timestampMs - this.lastTimestampMs) / 1000) : 0.033;
    const angularSpeed =
      this.prevTorsoAngle !== null ? Math.abs(hipAngle - this.prevTorsoAngle) / dtS : 0;
    this.prevTorsoAngle = hipAngle;
    this.lastTimestampMs = timestampMs;

    const transition = this.repMachine!.update({
      metric: hipAngle,
      timestampMs,
      confidence: quality.confidence,
      frameValid: true,
    });

    if (transition.phase !== 'READY') {
      this.minPrimaryInRep = Math.min(this.minPrimaryInRep, hipAngle);
      this.maxPrimaryInRep = Math.max(this.maxPrimaryInRep, hipAngle);
    }

    const romScore = normalizeScore(this.minPrimaryInRep, 58, 105, true);
    const tempoScore = normalizeScore(angularSpeed, 85, 195, true);
    const consistencyScore = normalizeScore(Math.abs(knee.y - hip.y), 0.04, 0.25, true);
    const completenessScore =
      transition.phase === 'READY' ? 86 : normalizeScore(this.minPrimaryInRep, 65, 102, true);

    const scoreComponents: ScoreComponent[] = [
      { key: 'rom', label: 'Range of Motion', weight: 35, score: Math.round(romScore) },
      { key: 'tempo', label: 'Tempo Control', weight: 25, score: Math.round(tempoScore) },
      { key: 'consistency', label: 'Movement Consistency', weight: 20, score: Math.round(consistencyScore) },
      { key: 'completeness', label: 'Rep Completeness', weight: 20, score: Math.round(completenessScore) },
    ];
    const formScore = computeWeightedScore(scoreComponents);

    const feedbackCandidates: FeedbackCandidate[] = [];
    if (transition.phase === 'ASCENDING' && this.minPrimaryInRep > 78) {
      const msg = 'Increase your range of motion.';
      feedbackCandidates.push({ code: 'situp-rom', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('situp-rom', msg);
    }
    if (angularSpeed > 135) {
      const msg = 'Slow the movement slightly.';
      feedbackCandidates.push({ code: 'situp-speed', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('situp-speed', msg);
    }
    if (consistencyScore < 65) {
      const msg = 'Keep your movement controlled.';
      feedbackCandidates.push({ code: 'situp-control', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('situp-control', msg);
    }
    if (feedbackCandidates.length === 0) {
      feedbackCandidates.push({
        code: 'situp-good',
        message: 'Smooth, controlled torso range.',
        severity: 'info',
      });
    }

    if (transition.phase !== 'READY') {
      this.repScoreSamples.push(formScore);
    }

    const completedRep = this.finalizeRepIfCompleted(
      transition.completedRep,
      transition.startTimeMs,
      transition.bottomTimeMs,
      transition.endTimeMs,
      formScore,
      quality.confidence,
      transition.minMetric,
      transition.maxMetric
    );

    const hipIdx = side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP;
    const status = formScore >= 72 ? 'good' : 'attention';

    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: false,
      confidence: quality.confidence,
      confidenceMessage: null,
      missingRegions: [],
      formScore,
      scoreComponents,
      repPhase: transition.phase,
      completedRep,
      totalReps: this.repCount,
      holdDurationMs: 0,
      isHolding: false,
      metrics: {
        'Torso Angle': `${Math.round(hipAngle)}°`,
        Speed: `${Math.round(angularSpeed)}°/s`,
        Control: `${Math.round(tempoScore)}%`,
      },
      angleLabels: [{ landmarkIndex: hipIdx, label: 'Hip', valueDeg: Math.round(hipAngle), status }],
      jointStatuses: {
        [POSE_LANDMARKS.LEFT_SHOULDER]: status,
        [POSE_LANDMARKS.RIGHT_SHOULDER]: status,
        [POSE_LANDMARKS.LEFT_HIP]: status,
        [POSE_LANDMARKS.RIGHT_HIP]: status,
        [POSE_LANDMARKS.LEFT_KNEE]: 'good',
        [POSE_LANDMARKS.RIGHT_KNEE]: 'good',
      },
      feedbackCandidates,
      limitationsActive: [],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 3. DEADLIFT ANALYZER                                                       */
/* -------------------------------------------------------------------------- */
export class DeadliftAnalyzer extends BaseExerciseAnalyzer {
  readonly exerciseId = 'deadlift' as const;

  constructor() {
    super();
    this.repMachine = new RepStateMachine({
      direction: 'increase-then-decrease',
      startThreshold: 102,
      descendTriggerThreshold: 112,
      targetThreshold: 158,
      minRepDurationMs: 900,
      minPhaseHoldFrames: 2,
      minConfidence: 0.65,
    });
  }

  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult {
    const def = EXERCISE_REGISTRY[this.exerciseId];
    const quality = checkRequiredLandmarks(
      landmarks,
      def.requiredLandmarks,
      0.52,
      def.confidenceThreshold
    );
    if (!quality.isValid) {
      return this.lowConfidenceResult(
        timestampMs,
        quality.confidence,
        quality.message ?? 'Adjust to a side view showing shoulders through ankles.',
        quality.missingRegions,
        quality.missingIndices,
        ['Bar path analysis is unavailable from this camera.']
      );
    }

    const side = pickDominantSide(landmarks);
    const lShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const lHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const lKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const lAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];

    const shoulder = side === 'left' ? lShoulder : rShoulder;
    const hip = side === 'left' ? lHip : rHip;
    const knee = side === 'left' ? lKnee : rKnee;
    const ankle = side === 'left' ? lAnkle : rAnkle;

    const hipAngle = calculateAngle(shoulder, hip, knee);
    const kneeAngle = calculateAngle(hip, knee, ankle);
    const torsoDeviation = calculateVerticalDeviation(hip, shoulder);

    const transition = this.repMachine!.update({
      metric: hipAngle,
      timestampMs,
      confidence: quality.confidence,
      frameValid: true,
    });

    if (transition.phase !== 'READY') {
      this.torsoAnglesInRep.push(torsoDeviation);
      this.maxPrimaryInRep = Math.max(this.maxPrimaryInRep, hipAngle);
    }

    const hingeScore = normalizeScore(hipAngle >= 145 ? 165 : hipAngle, 155, 80, false);
    const torsoDelta = Math.abs(hipAngle - kneeAngle);
    const timingScore = normalizeScore(torsoDelta, 12, 55, true);
    const balanceDiff = Math.abs(calculateAngle(lShoulder, lHip, lKnee) - calculateAngle(rShoulder, rHip, rKnee));
    const balanceScore = normalizeScore(balanceDiff, 6, 28, true);
    const torsoScore = normalizeScore(torsoDeviation, 28, 72, true);
    const lockoutScore = normalizeScore(this.maxPrimaryInRep, 168, 138, false);

    const scoreComponents: ScoreComponent[] = [
      { key: 'hinge', label: 'Hip Hinge', weight: 30, score: Math.round(hingeScore) },
      { key: 'torso', label: 'Torso Consistency', weight: 25, score: Math.round(torsoScore) },
      { key: 'timing', label: 'Hip/Knee Timing', weight: 20, score: Math.round(timingScore) },
      { key: 'balance', label: 'Balance & Symmetry', weight: 15, score: Math.round(balanceScore) },
      { key: 'lockout', label: 'Lockout Position', weight: 10, score: Math.round(lockoutScore) },
    ];
    const formScore = computeWeightedScore(scoreComponents);

    const feedbackCandidates: FeedbackCandidate[] = [];
    if (torsoScore < 68) {
      const msg = 'Your torso angle changed significantly during the lift.';
      feedbackCandidates.push({ code: 'deadlift-torso', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('deadlift-torso', msg);
    }
    if (timingScore < 65) {
      const msg = 'Try maintaining a more consistent hinge pattern.';
      feedbackCandidates.push({ code: 'deadlift-hinge', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('deadlift-hinge', msg);
    }
    if (feedbackCandidates.length === 0) {
      feedbackCandidates.push({
        code: 'deadlift-good',
        message: 'Consistent hip hinge and lockout alignment.',
        severity: 'info',
      });
    }

    if (transition.phase !== 'READY') {
      this.repScoreSamples.push(formScore);
    }

    const completedRep = this.finalizeRepIfCompleted(
      transition.completedRep,
      transition.startTimeMs,
      transition.bottomTimeMs,
      transition.endTimeMs,
      formScore,
      quality.confidence,
      transition.minMetric,
      transition.maxMetric
    );

    const status = formScore >= 72 ? 'good' : 'attention';
    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: false,
      confidence: quality.confidence,
      confidenceMessage: null,
      missingRegions: [],
      formScore,
      scoreComponents,
      repPhase: transition.phase,
      completedRep,
      totalReps: this.repCount,
      holdDurationMs: 0,
      isHolding: false,
      metrics: {
        'Hip Angle': `${Math.round(hipAngle)}°`,
        'Knee Angle': `${Math.round(kneeAngle)}°`,
        'Bar Path': 'Unavailable',
      },
      angleLabels: [
        {
          landmarkIndex: side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP,
          label: 'Hip',
          valueDeg: Math.round(hipAngle),
          status,
        },
      ],
      jointStatuses: {
        [POSE_LANDMARKS.LEFT_SHOULDER]: status,
        [POSE_LANDMARKS.RIGHT_SHOULDER]: status,
        [POSE_LANDMARKS.LEFT_HIP]: status,
        [POSE_LANDMARKS.RIGHT_HIP]: status,
        [POSE_LANDMARKS.LEFT_KNEE]: 'good',
        [POSE_LANDMARKS.RIGHT_KNEE]: 'good',
        [POSE_LANDMARKS.LEFT_ANKLE]: 'good',
        [POSE_LANDMARKS.RIGHT_ANKLE]: 'good',
      },
      feedbackCandidates,
      limitationsActive: ['Bar path analysis is unavailable from this camera.'],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 4. BENCH PRESS ANALYZER (Conservative)                                     */
/* -------------------------------------------------------------------------- */
export class BenchPressAnalyzer extends BaseExerciseAnalyzer {
  readonly exerciseId = 'bench-press' as const;

  constructor() {
    super();
    this.repMachine = new RepStateMachine({
      direction: 'decrease-then-increase',
      startThreshold: 152,
      descendTriggerThreshold: 142,
      targetThreshold: 98,
      minRepDurationMs: 800,
      minPhaseHoldFrames: 2,
      minConfidence: 0.68,
    });
  }

  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult {
    const def = EXERCISE_REGISTRY[this.exerciseId];
    const quality = checkRequiredLandmarks(
      landmarks,
      def.requiredLandmarks,
      0.56,
      def.confidenceThreshold
    );
    if (!quality.isValid) {
      return this.lowConfidenceResult(
        timestampMs,
        quality.confidence,
        'Limited camera view. Move the camera to an elevated side/diagonal position for better analysis.',
        quality.missingRegions,
        quality.missingIndices,
        ['Bar path, exact chest touch point, and load safety cannot be evaluated from a webcam.']
      );
    }

    const lShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const lElbow = landmarks[POSE_LANDMARKS.LEFT_ELBOW];
    const rElbow = landmarks[POSE_LANDMARKS.RIGHT_ELBOW];
    const lWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
    const rWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];

    const lElbowAngle = calculateAngle(lShoulder, lElbow, lWrist);
    const rElbowAngle = calculateAngle(rShoulder, rElbow, rWrist);
    const avgElbow = (lElbowAngle + rElbowAngle) / 2;

    const transition = this.repMachine!.update({
      metric: avgElbow,
      timestampMs,
      confidence: quality.confidence,
      frameValid: true,
    });

    if (transition.phase !== 'READY') {
      this.minPrimaryInRep = Math.min(this.minPrimaryInRep, avgElbow);
    }

    const symmetryDiff = Math.abs(lElbowAngle - rElbowAngle);
    const symmetryScore = normalizeScore(symmetryDiff, 6, 26, true);
    const stackDev =
      (calculateVerticalDeviation(lElbow, lWrist) + calculateVerticalDeviation(rElbow, rWrist)) / 2;
    const wristStackScore = normalizeScore(stackDev, 10, 38, true);
    const romScore = normalizeScore(this.minPrimaryInRep, 88, 128, true);
    const controlScore = 82;

    const scoreComponents: ScoreComponent[] = [
      { key: 'symmetry', label: 'Left/Right Symmetry', weight: 35, score: Math.round(symmetryScore) },
      { key: 'wristStack', label: 'Wrist-Elbow Alignment', weight: 25, score: Math.round(wristStackScore) },
      { key: 'rom', label: 'Motion Range', weight: 25, score: Math.round(romScore) },
      { key: 'control', label: 'Tempo Control', weight: 15, score: controlScore },
    ];
    const formScore = computeWeightedScore(scoreComponents);

    const feedbackCandidates: FeedbackCandidate[] = [];
    if (symmetryScore < 68) {
      const msg = 'Keep left and right elbow motion balanced.';
      feedbackCandidates.push({ code: 'bench-symmetry', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('bench-symmetry', msg);
    }
    if (wristStackScore < 66) {
      const msg = 'Stack wrists more steadily over your elbows.';
      feedbackCandidates.push({ code: 'bench-stack', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('bench-stack', msg);
    }
    if (feedbackCandidates.length === 0) {
      feedbackCandidates.push({
        code: 'bench-good',
        message: 'Balanced upper-body pressing symmetry.',
        severity: 'info',
      });
    }

    if (transition.phase !== 'READY') {
      this.repScoreSamples.push(formScore);
    }

    const completedRep = this.finalizeRepIfCompleted(
      transition.completedRep,
      transition.startTimeMs,
      transition.bottomTimeMs,
      transition.endTimeMs,
      formScore,
      quality.confidence,
      transition.minMetric,
      transition.maxMetric
    );

    const status = formScore >= 72 ? 'good' : 'attention';
    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: false,
      confidence: quality.confidence,
      confidenceMessage: null,
      missingRegions: [],
      formScore,
      scoreComponents,
      repPhase: transition.phase,
      completedRep,
      totalReps: this.repCount,
      holdDurationMs: 0,
      isHolding: false,
      metrics: {
        'Elbow Angle': `${Math.round(avgElbow)}°`,
        Symmetry: `${Math.round(symmetryScore)}%`,
        'Bar Path': 'Unavailable',
      },
      angleLabels: [
        { landmarkIndex: POSE_LANDMARKS.LEFT_ELBOW, label: 'Elbow', valueDeg: Math.round(lElbowAngle), status },
      ],
      jointStatuses: {
        [POSE_LANDMARKS.LEFT_SHOULDER]: status,
        [POSE_LANDMARKS.RIGHT_SHOULDER]: status,
        [POSE_LANDMARKS.LEFT_ELBOW]: status,
        [POSE_LANDMARKS.RIGHT_ELBOW]: status,
        [POSE_LANDMARKS.LEFT_WRIST]: wristStackScore >= 66 ? 'good' : 'attention',
        [POSE_LANDMARKS.RIGHT_WRIST]: wristStackScore >= 66 ? 'good' : 'attention',
      },
      feedbackCandidates,
      limitationsActive: [
        'Conservative camera analysis: exact bar path, chest touch point, and load safety are not measured.',
      ],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 5. PLANCHE LEAN ANALYZER (Static Hold)                                     */
/* -------------------------------------------------------------------------- */
export class PlancheLeanAnalyzer extends BaseExerciseAnalyzer {
  readonly exerciseId = 'planche-lean' as const;

  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult {
    const def = EXERCISE_REGISTRY[this.exerciseId];
    const quality = checkRequiredLandmarks(
      landmarks,
      def.requiredLandmarks,
      0.52,
      def.confidenceThreshold
    );
    if (!quality.isValid) {
      return this.lowConfidenceResult(
        timestampMs,
        quality.confidence,
        quality.message ?? 'Keep wrists, elbows, shoulders, and hips visible in side view.',
        quality.missingRegions,
        quality.missingIndices,
        ['Scapular mechanics cannot be precisely detected from a single webcam.']
      );
    }

    const side = pickDominantSide(landmarks);
    const wrist = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_WRIST : POSE_LANDMARKS.RIGHT_WRIST];
    const elbow = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_ELBOW : POSE_LANDMARKS.RIGHT_ELBOW];
    const shoulder = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_SHOULDER : POSE_LANDMARKS.RIGHT_SHOULDER];
    const hip = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP];
    const ankleIdx = side === 'left' ? POSE_LANDMARKS.LEFT_ANKLE : POSE_LANDMARKS.RIGHT_ANKLE;
    const ankle = landmarks[ankleIdx];

    const elbowAngle = calculateAngle(shoulder, elbow, wrist);
    const leanAngle = calculateVerticalDeviation(wrist, shoulder);
    const bodyLineScore =
      (ankle?.visibility ?? 0) >= 0.45
        ? calculateAlignment(shoulder, hip, ankle, 30)
        : normalizeScore(Math.abs(shoulder.y - hip.y), 0.05, 0.22, true);

    const elbowScore = normalizeScore(elbowAngle, 170, 145, false);
    const leanScore = normalizeScore(leanAngle, 25, 8, false);
    const stabilityScore = bodyLineScore >= 65 && elbowScore >= 70 ? 86 : 64;

    const isHolding = leanAngle >= 10 && elbowAngle >= 145 && bodyLineScore >= 52;
    this.updateHoldTimer(isHolding, timestampMs);

    const scoreComponents: ScoreComponent[] = [
      { key: 'elbowExtension', label: 'Elbow Extension', weight: 30, score: Math.round(elbowScore) },
      { key: 'shoulderLean', label: 'Shoulder Lean', weight: 25, score: Math.round(leanScore) },
      { key: 'bodyLine', label: 'Body Alignment', weight: 25, score: Math.round(bodyLineScore) },
      { key: 'stability', label: 'Hold Stability', weight: 20, score: stabilityScore },
    ];
    const formScore = computeWeightedScore(scoreComponents);

    const feedbackCandidates: FeedbackCandidate[] = [];
    if (elbowScore < 72) {
      feedbackCandidates.push({
        code: 'planche-elbow',
        message: 'Focus on keeping both elbows more fully extended.',
        severity: 'attention',
      });
    }
    if (bodyLineScore < 68) {
      feedbackCandidates.push({
        code: 'planche-hip-sag',
        message: 'Maintain a steadier hip line to reduce sag.',
        severity: 'attention',
      });
    }
    if (leanScore < 65) {
      feedbackCandidates.push({
        code: 'planche-lean',
        message: 'Shift your shoulders slightly forward past your wrists.',
        severity: 'attention',
      });
    }
    if (feedbackCandidates.length === 0) {
      feedbackCandidates.push({
        code: 'planche-good',
        message: 'Solid straight-arm lean alignment.',
        severity: 'info',
      });
    }

    const status = formScore >= 72 ? 'good' : 'attention';
    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: false,
      confidence: quality.confidence,
      confidenceMessage: null,
      missingRegions: [],
      formScore,
      scoreComponents,
      repPhase: isHolding ? 'BOTTOM' : 'READY',
      completedRep: null,
      totalReps: 0,
      holdDurationMs: this.totalHoldMs,
      isHolding,
      metrics: {
        'Elbow Lock': `${Math.round(elbowAngle)}°`,
        'Lean Angle': `${Math.round(leanAngle)}°`,
        Hold: `${(this.totalHoldMs / 1000).toFixed(1)}s`,
      },
      angleLabels: [
        {
          landmarkIndex: side === 'left' ? POSE_LANDMARKS.LEFT_ELBOW : POSE_LANDMARKS.RIGHT_ELBOW,
          label: 'Elbow',
          valueDeg: Math.round(elbowAngle),
          status: elbowScore >= 72 ? 'good' : 'attention',
        },
      ],
      jointStatuses: {
        [POSE_LANDMARKS.LEFT_WRIST]: 'good',
        [POSE_LANDMARKS.RIGHT_WRIST]: 'good',
        [POSE_LANDMARKS.LEFT_ELBOW]: elbowScore >= 72 ? 'good' : 'attention',
        [POSE_LANDMARKS.RIGHT_ELBOW]: elbowScore >= 72 ? 'good' : 'attention',
        [POSE_LANDMARKS.LEFT_SHOULDER]: status,
        [POSE_LANDMARKS.RIGHT_SHOULDER]: status,
        [POSE_LANDMARKS.LEFT_HIP]: bodyLineScore >= 68 ? 'good' : 'attention',
        [POSE_LANDMARKS.RIGHT_HIP]: bodyLineScore >= 68 ? 'good' : 'attention',
      },
      feedbackCandidates,
      limitationsActive: [
        'Scapular mechanics cannot be precisely evaluated from a standard webcam.',
      ],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 6. FRONT LEVER RAISE ANALYZER (Conservative Threshold)                     */
/* -------------------------------------------------------------------------- */
export class FrontLeverRaiseAnalyzer extends BaseExerciseAnalyzer {
  readonly exerciseId = 'front-lever-raise' as const;

  constructor() {
    super();
    this.repMachine = new RepStateMachine({
      direction: 'decrease-then-increase',
      startThreshold: 68,
      descendTriggerThreshold: 55,
      targetThreshold: 22,
      minRepDurationMs: 1000,
      minPhaseHoldFrames: 2,
      minConfidence: 0.72,
    });
  }

  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult {
    const def = EXERCISE_REGISTRY[this.exerciseId];
    const quality = checkRequiredLandmarks(
      landmarks,
      def.requiredLandmarks,
      0.58,
      def.confidenceThreshold
    );
    if (!quality.isValid) {
      return this.lowConfidenceResult(
        timestampMs,
        quality.confidence,
        'Front lever analysis is uncertain from this camera angle.',
        quality.missingRegions,
        quality.missingIndices,
        ['Single-camera depth limits horizontal lever precision; score withheld below 72% confidence.']
      );
    }

    const side = pickDominantSide(landmarks);
    const shoulder = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_SHOULDER : POSE_LANDMARKS.RIGHT_SHOULDER];
    const hip = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP];
    const knee = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_KNEE : POSE_LANDMARKS.RIGHT_KNEE];
    const ankle = landmarks[side === 'left' ? POSE_LANDMARKS.LEFT_ANKLE : POSE_LANDMARKS.RIGHT_ANKLE];

    const bodyHorizontalDev = calculateHorizontalDeviation(shoulder, ankle);
    const alignmentScore = calculateAlignment(shoulder, hip, ankle, 30);
    const kneeAngle = calculateAngle(hip, knee, ankle);
    const kneeScore = normalizeScore(kneeAngle, 168, 130, false);

    const transition = this.repMachine!.update({
      metric: bodyHorizontalDev,
      timestampMs,
      confidence: quality.confidence,
      frameValid: true,
    });

    if (transition.phase !== 'READY') {
      this.minPrimaryInRep = Math.min(this.minPrimaryInRep, bodyHorizontalDev);
    }

    const romScore = normalizeScore(this.minPrimaryInRep, 10, 48, true);
    const controlScore = alignmentScore >= 65 ? 84 : 62;

    const scoreComponents: ScoreComponent[] = [
      { key: 'alignment', label: 'Shoulder-Hip Line', weight: 30, score: Math.round(alignmentScore) },
      { key: 'kneeBend', label: 'Knee Extension', weight: 25, score: Math.round(kneeScore) },
      { key: 'rom', label: 'Range of Motion', weight: 25, score: Math.round(romScore) },
      { key: 'control', label: 'Control & Stability', weight: 20, score: controlScore },
    ];
    const formScore = computeWeightedScore(scoreComponents);

    const feedbackCandidates: FeedbackCandidate[] = [];
    if (alignmentScore < 68) {
      const msg = 'Keep hips aligned with your shoulders as you raise.';
      feedbackCandidates.push({ code: 'fl-hip-drop', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('fl-hip-drop', msg);
    }
    if (kneeScore < 72) {
      const msg = 'Reduce knee bend for a cleaner lever line.';
      feedbackCandidates.push({ code: 'fl-knee', message: msg, severity: 'attention' });
      this.repFeedbackMap.set('fl-knee', msg);
    }
    if (feedbackCandidates.length === 0) {
      feedbackCandidates.push({
        code: 'fl-good',
        message: 'Strong horizontal line and control.',
        severity: 'info',
      });
    }

    if (transition.phase !== 'READY') {
      this.repScoreSamples.push(formScore);
    }

    const completedRep = this.finalizeRepIfCompleted(
      transition.completedRep,
      transition.startTimeMs,
      transition.bottomTimeMs,
      transition.endTimeMs,
      formScore,
      quality.confidence,
      transition.minMetric,
      transition.maxMetric
    );

    const status = formScore >= 72 ? 'good' : 'attention';
    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: false,
      confidence: quality.confidence,
      confidenceMessage: null,
      missingRegions: [],
      formScore,
      scoreComponents,
      repPhase: transition.phase,
      completedRep,
      totalReps: this.repCount,
      holdDurationMs: 0,
      isHolding: false,
      metrics: {
        'Body Angle': `${Math.round(bodyHorizontalDev)}°`,
        'Knee Lock': `${Math.round(kneeAngle)}°`,
        Line: `${Math.round(alignmentScore)}%`,
      },
      angleLabels: [
        {
          landmarkIndex: side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP,
          label: 'Line',
          valueDeg: Math.round(bodyHorizontalDev),
          status,
        },
      ],
      jointStatuses: {
        [POSE_LANDMARKS.LEFT_SHOULDER]: status,
        [POSE_LANDMARKS.RIGHT_SHOULDER]: status,
        [POSE_LANDMARKS.LEFT_HIP]: status,
        [POSE_LANDMARKS.RIGHT_HIP]: status,
        [POSE_LANDMARKS.LEFT_KNEE]: kneeScore >= 72 ? 'good' : 'attention',
        [POSE_LANDMARKS.RIGHT_KNEE]: kneeScore >= 72 ? 'good' : 'attention',
        [POSE_LANDMARKS.LEFT_ANKLE]: 'good',
        [POSE_LANDMARKS.RIGHT_ANKLE]: 'good',
      },
      feedbackCandidates,
      limitationsActive: [
        'Conservative confidence mode active due to single-camera depth limits.',
      ],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 7. L-SIT ANALYZER (Static Hold, Pauses if Feet Hidden)                     */
/* -------------------------------------------------------------------------- */
export class LSitAnalyzer extends BaseExerciseAnalyzer {
  readonly exerciseId = 'l-sit' as const;

  analyze(landmarks: NormalizedLandmark[], timestampMs: number): ExerciseFrameResult {
    const def = EXERCISE_REGISTRY[this.exerciseId];
    const quality = checkRequiredLandmarks(
      landmarks,
      def.requiredLandmarks,
      0.52,
      def.confidenceThreshold
    );
    if (!quality.isValid) {
      const feetMissing = quality.missingRegions.includes('foot') || quality.missingRegions.includes('ankle');
      return this.lowConfidenceResult(
        timestampMs,
        quality.confidence,
        feetMissing
          ? 'Your feet are not clearly visible. Leg analysis is paused — move the camera back.'
          : quality.message ?? 'Adjust camera so hips, knees, and feet remain visible.',
        quality.missingRegions,
        quality.missingIndices
      );
    }

    const lShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const lHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const lKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const lAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];

    const lHipAngle = calculateAngle(lShoulder, lHip, lKnee);
    const rHipAngle = calculateAngle(rShoulder, rHip, rKnee);
    const avgHipAngle = (lHipAngle + rHipAngle) / 2;

    const lKneeAngle = calculateAngle(lHip, lKnee, lAnkle);
    const rKneeAngle = calculateAngle(rHip, rKnee, rAnkle);
    const avgKneeAngle = (lKneeAngle + rKneeAngle) / 2;

    const legHorizontalDev =
      (calculateHorizontalDeviation(lHip, lAnkle) + calculateHorizontalDeviation(rHip, rAnkle)) / 2;
    const torsoDeviation = calculateVerticalDeviation(midpoint(lHip, rHip), midpoint(lShoulder, rShoulder));

    const hipFlexionScore = normalizeScore(Math.abs(avgHipAngle - 90), 8, 35, true);
    const kneeExtScore = normalizeScore(avgKneeAngle, 168, 132, false);
    const legLevelScore = normalizeScore(legHorizontalDev, 8, 32, true);
    const symScore = normalizeScore(Math.abs(lKneeAngle - rKneeAngle) + Math.abs(lHipAngle - rHipAngle), 8, 35, true);
    const torsoScore = normalizeScore(torsoDeviation, 10, 32, true);

    const isHolding = avgHipAngle >= 65 && avgHipAngle <= 122 && legHorizontalDev <= 28;
    this.updateHoldTimer(isHolding, timestampMs);

    const scoreComponents: ScoreComponent[] = [
      { key: 'hipFlexion', label: 'Hip Flexion', weight: 30, score: Math.round(hipFlexionScore) },
      { key: 'kneeExtension', label: 'Knee Extension', weight: 25, score: Math.round(kneeExtScore) },
      { key: 'legHorizontal', label: 'Leg Level', weight: 20, score: Math.round(legLevelScore) },
      { key: 'symmetry', label: 'Left/Right Consistency', weight: 15, score: Math.round(symScore) },
      { key: 'torso', label: 'Torso Uprightness', weight: 10, score: Math.round(torsoScore) },
    ];
    const formScore = computeWeightedScore(scoreComponents);

    const feedbackCandidates: FeedbackCandidate[] = [];
    if (kneeExtScore < 72) {
      feedbackCandidates.push({
        code: 'lsit-knee',
        message: 'Try to keep your knees more fully extended.',
        severity: 'attention',
      });
    }
    if (legLevelScore < 68 || symScore < 68) {
      feedbackCandidates.push({
        code: 'lsit-legs',
        message: 'Maintain a more consistent leg position.',
        severity: 'attention',
      });
    }
    if (feedbackCandidates.length === 0) {
      feedbackCandidates.push({
        code: 'lsit-good',
        message: 'Balanced L-shape flexion and knee extension.',
        severity: 'info',
      });
    }

    const side = pickDominantSide(landmarks);
    const status = formScore >= 72 ? 'good' : 'attention';

    return {
      exerciseId: this.exerciseId,
      timestampMs,
      isLowConfidence: false,
      confidence: quality.confidence,
      confidenceMessage: null,
      missingRegions: [],
      formScore,
      scoreComponents,
      repPhase: isHolding ? 'BOTTOM' : 'READY',
      completedRep: null,
      totalReps: 0,
      holdDurationMs: this.totalHoldMs,
      isHolding,
      metrics: {
        'Hip Angle': `${Math.round(avgHipAngle)}°`,
        'Knee Lock': `${Math.round(avgKneeAngle)}°`,
        Hold: `${(this.totalHoldMs / 1000).toFixed(1)}s`,
      },
      angleLabels: [
        {
          landmarkIndex: side === 'left' ? POSE_LANDMARKS.LEFT_HIP : POSE_LANDMARKS.RIGHT_HIP,
          label: 'Hip',
          valueDeg: Math.round(avgHipAngle),
          status,
        },
        {
          landmarkIndex: side === 'left' ? POSE_LANDMARKS.LEFT_KNEE : POSE_LANDMARKS.RIGHT_KNEE,
          label: 'Knee',
          valueDeg: Math.round(avgKneeAngle),
          status: kneeExtScore >= 72 ? 'good' : 'attention',
        },
      ],
      jointStatuses: {
        [POSE_LANDMARKS.LEFT_SHOULDER]: 'good',
        [POSE_LANDMARKS.RIGHT_SHOULDER]: 'good',
        [POSE_LANDMARKS.LEFT_HIP]: status,
        [POSE_LANDMARKS.RIGHT_HIP]: status,
        [POSE_LANDMARKS.LEFT_KNEE]: kneeExtScore >= 72 ? 'good' : 'attention',
        [POSE_LANDMARKS.RIGHT_KNEE]: kneeExtScore >= 72 ? 'good' : 'attention',
        [POSE_LANDMARKS.LEFT_ANKLE]: legLevelScore >= 68 ? 'good' : 'attention',
        [POSE_LANDMARKS.RIGHT_ANKLE]: legLevelScore >= 68 ? 'good' : 'attention',
        [POSE_LANDMARKS.LEFT_FOOT_INDEX]: 'good',
        [POSE_LANDMARKS.RIGHT_FOOT_INDEX]: 'good',
      },
      feedbackCandidates,
      limitationsActive: [],
    };
  }
}

export function createExerciseAnalyzer(exerciseId: SupportedExerciseId): ExerciseAnalyzer {
  switch (exerciseId) {
    case 'squat':
      return new SquatAnalyzer();
    case 'sit-up':
      return new SitUpAnalyzer();
    case 'deadlift':
      return new DeadliftAnalyzer();
    case 'bench-press':
      return new BenchPressAnalyzer();
    case 'planche-lean':
      return new PlancheLeanAnalyzer();
    case 'front-lever-raise':
      return new FrontLeverRaiseAnalyzer();
    case 'l-sit':
      return new LSitAnalyzer();
  }
}
