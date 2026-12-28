import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAngle,
  calculateDistance,
  calculateHorizontalDeviation,
  calculateVerticalDeviation,
  checkRequiredLandmarks,
  normalizeScore,
} from './geometry';
import { LandmarkSmoother } from './smoothing';
import { RepStateMachine } from './rep-detection';
import { classifyConfidence, classifyFormScore, computeWeightedScore, FeedbackDebouncer } from './scoring';
import { createExerciseAnalyzer } from './exercises/analyzers';
import { generateSyntheticPoseFrame } from './syntheticPose';
import { ExerciseAnalysisController } from './controller';

test('calculateAngle computes accurate right and straight angles', () => {
  const right = calculateAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 });
  assert.ok(Math.abs(right - 90) < 0.01);

  const straight = calculateAngle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 });
  assert.ok(Math.abs(straight - 180) < 0.01);
});

test('calculateDistance and deviations return expected values', () => {
  assert.ok(Math.abs(calculateDistance({ x: 0, y: 0 }, { x: 3, y: 4 }) - 5) < 0.001);
  assert.ok(Math.abs(calculateHorizontalDeviation({ x: 0, y: 0 }, { x: 1, y: 0 })) < 0.01);
  assert.ok(Math.abs(calculateVerticalDeviation({ x: 0, y: 0 }, { x: 0, y: 1 })) < 0.01);
  assert.equal(normalizeScore(90, 90, 140, true), 100);
  assert.equal(normalizeScore(140, 90, 140, true), 0);
});

test('checkRequiredLandmarks flags missing ankles cleanly', () => {
  const frame = generateSyntheticPoseFrame('squat', 0, 'low-confidence');
  const quality = checkRequiredLandmarks(frame.landmarks, [11, 23, 25, 27], 0.5, 0.65);
  assert.equal(quality.isValid, false);
  assert.ok(quality.missingRegions.includes('ankle'));
  assert.ok(quality.message?.includes('not clearly visible'));
});

test('LandmarkSmoother dampens single-frame jitter spikes', () => {
  const smoother = new LandmarkSmoother({ mode: 'low-pass', alpha: 0.4, maxJumpThreshold: 0.2 });
  const base = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
  smoother.smooth(base);

  const spike = base.map((lm, i) =>
    i === 25 ? { ...lm, x: 0.95, y: 0.5, visibility: 0.4 } : lm
  );
  const smoothed = smoother.smooth(spike);
  assert.ok(Math.abs(smoothed[25].x - 0.5) < 0.01, 'spike should be rejected when visibility is low');
});

test('RepStateMachine counts valid squat rep and ignores partial jitter', () => {
  const machine = new RepStateMachine({
    direction: 'decrease-then-increase',
    startThreshold: 158,
    descendTriggerThreshold: 148,
    targetThreshold: 112,
    minRepDurationMs: 600,
    minPhaseHoldFrames: 2,
    minConfidence: 0.6,
  });

  // Partial dip -> should NOT count
  const partialAngles = [170, 142, 140, 130, 160, 165];
  partialAngles.forEach((a, i) => {
    const res = machine.update({ metric: a, timestampMs: i * 120, confidence: 0.9, frameValid: true });
    assert.equal(res.completedRep, false);
  });
  assert.equal(machine.totalReps, 0);

  // Full controlled rep
  const fullAngles = [165, 145, 140, 125, 108, 100, 115, 135, 160, 165];
  let completed = false;
  fullAngles.forEach((a, i) => {
    const res = machine.update({
      metric: a,
      timestampMs: 1000 + i * 150,
      confidence: 0.92,
      frameValid: true,
    });
    if (res.completedRep) completed = true;
  });
  assert.equal(completed, true);
  assert.equal(machine.totalReps, 1);
});

test('scoring engine separates confidence from form score and uses non-judgmental labels', () => {
  const score = computeWeightedScore([
    { key: 'depth', label: 'Depth', weight: 30, score: 90 },
    { key: 'torso', label: 'Torso', weight: 70, score: 80 },
  ]);
  assert.equal(score, 83);
  assert.equal(classifyFormScore(null).label, 'Form score unavailable');
  assert.equal(classifyFormScore(92).label, 'Excellent technical consistency');
  assert.equal(classifyFormScore(68).label, 'Needs attention');
  assert.equal(classifyConfidence(0.94).label, 'High');
  assert.equal(classifyConfidence(0.45).label, 'Low');
});

test('FeedbackDebouncer enforces persistence before displaying feedback', () => {
  const debouncer = new FeedbackDebouncer(350, 800);
  const cand = [{ code: 'squat-depth', message: 'Try reaching slightly deeper.', severity: 'attention' as const }];

  assert.equal(debouncer.update(cand, 0).length, 0);
  assert.equal(debouncer.update(cand, 200).length, 0);
  assert.equal(debouncer.update(cand, 400).length, 1);
  // Remains smoothly shown briefly after correction
  assert.equal(debouncer.update([], 600).length, 1);
  // Clears after cooldown
  assert.equal(debouncer.update([], 1400).length, 0);
});

test('All 7 exercise analyzers withhold score on low confidence and count/hold on valid motion', () => {
  const exercises = [
    'squat',
    'sit-up',
    'deadlift',
    'bench-press',
    'planche-lean',
    'front-lever-raise',
    'l-sit',
  ] as const;

  for (const id of exercises) {
    const analyzer = createExerciseAnalyzer(id);
    const lowFrame = generateSyntheticPoseFrame(id, 0, 'low-confidence');
    const lowRes = analyzer.analyze(lowFrame.landmarks, 0);
    assert.equal(lowRes.isLowConfidence, true, `${id} should flag low confidence`);
    assert.equal(lowRes.formScore, null, `${id} must withhold form score when low confidence`);
  }

  // Verify controller counts squat reps over simulated sequence
  const controller = new ExerciseAnalysisController('squat');
  for (let t = 0; t <= 6200; t += 100) {
    const frame = generateSyntheticPoseFrame('squat', t, 'good');
    controller.processPoseFrame(frame);
  }
  const summary = controller.buildSummary();
  assert.ok(summary.completedReps >= 1, `expected >= 1 squat rep, got ${summary.completedReps}`);
  assert.ok(summary.averageFormScore !== null && summary.averageFormScore >= 60);
});
