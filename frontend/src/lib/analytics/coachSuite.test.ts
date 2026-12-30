import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyStreak,
  computeExerciseImprovement,
  computeTopRecurringMistake,
  computeYesterdayVsToday,
  type WorkoutSessionRecord,
} from './workoutAnalytics';
import { computeAngleDeltas, isScoreDipBelowPB } from './pbHelpers';
import { generateWorkoutCalendarIcs } from './icsGenerator';

function makeWorkout(
  id: string,
  exercise_type: string,
  accuracy_score: number,
  created_at: string,
  error_breakdown: WorkoutSessionRecord['error_breakdown'] = []
): WorkoutSessionRecord {
  return {
    id,
    user_id: null,
    exercise_type,
    accuracy_score,
    reps: 10,
    duration_seconds: 60,
    avg_joint_angles: { knee: 95 },
    error_breakdown,
    source: 'live',
    created_at,
    synced_to_cloud: false,
  };
}

test('computeYesterdayVsToday tracks exercises, streak, and top weekly mistake', () => {
  const now = new Date(2026, 11, 30, 18, 0, 0); // Dec 30, 2026 local
  const workouts: WorkoutSessionRecord[] = [
    makeWorkout('w1', 'squat', 88, new Date(2026, 11, 30, 9, 0, 0).toISOString(), [
      { issue: 'Knees caving inward', count: 3 },
    ]),
    makeWorkout('w2', 'deadlift', 80, new Date(2026, 11, 29, 17, 0, 0).toISOString(), [
      { issue: 'Knees caving inward', count: 2 },
      { issue: 'Excessive torso lean', count: 1 },
    ]),
    makeWorkout('w3', 'squat', 76, new Date(2026, 11, 28, 17, 0, 0).toISOString(), [
      { issue: 'Excessive torso lean', count: 2 },
    ]),
    // Outside 7-day window — should NOT affect top weekly mistake
    makeWorkout('w4', 'squat', 70, new Date(2026, 11, 10, 17, 0, 0).toISOString(), [
      { issue: 'Old mistake', count: 99 },
    ]),
  ];

  const summary = computeYesterdayVsToday(workouts, now);
  assert.deepEqual(summary.todayExercises, ['squat']);
  assert.deepEqual(summary.yesterdayExercises, ['deadlift']);
  assert.equal(summary.todayCount, 1);
  assert.equal(summary.yesterdayCount, 1);
  assert.equal(summary.streakDays, 3);
  assert.deepEqual(summary.topWeeklyMistake, { issue: 'Knees caving inward', count: 5 });
  assert.equal(computeDailyStreak(workouts, now), 3);
  assert.deepEqual(computeTopRecurringMistake(workouts, 7, now), {
    issue: 'Knees caving inward',
    count: 5,
  });
});

test('computeDailyStreak resets when neither today nor yesterday has a workout', () => {
  const now = new Date(2026, 11, 30, 18, 0, 0);
  const workouts = [
    makeWorkout('w1', 'squat', 80, new Date(2026, 11, 27, 10, 0, 0).toISOString()),
  ];
  assert.equal(computeDailyStreak(workouts, now), 0);
});

test('computeExerciseImprovement computes starting, latest, PB, and net improvement chronologically', () => {
  const workouts = [
    makeWorkout('latest', 'squat', 86, '2026-12-30T10:00:00Z'),
    makeWorkout('first', 'squat', 72, '2026-12-01T10:00:00Z'),
    makeWorkout('peak', 'squat', 91, '2026-12-15T10:00:00Z'),
    makeWorkout('other', 'deadlift', 99, '2026-12-20T10:00:00Z'),
  ];

  const stats = computeExerciseImprovement(workouts, 'squat');
  assert.deepEqual(stats, {
    startingScore: 72,
    latestScore: 86,
    personalBest: 91,
    netImprovement: 14,
    sessionCount: 3,
  });

  const empty = computeExerciseImprovement(workouts, 'l-sit');
  assert.deepEqual(empty, {
    startingScore: null,
    latestScore: null,
    personalBest: null,
    netImprovement: null,
    sessionCount: 0,
  });
});

test('isScoreDipBelowPB and computeAngleDeltas detect >=10% drops and angle differences', () => {
  assert.equal(isScoreDipBelowPB(82, 92), true);
  assert.equal(isScoreDipBelowPB(82.1, 92), false);
  assert.equal(isScoreDipBelowPB(75, 92), true);
  assert.equal(isScoreDipBelowPB(null, 92), false);

  const deltas = computeAngleDeltas({ knee: 108.4, torso: 42 }, { knee: 94.0, torso: 30 });
  assert.deepEqual(deltas, [
    { joint: 'knee', label: 'Knee', todayDeg: 108.4, bestDeg: 94, deltaDeg: 14.4 },
    { joint: 'torso', label: 'Torso', todayDeg: 42, bestDeg: 30, deltaDeg: 12 },
  ]);
});

test('generateWorkoutCalendarIcs emits valid RFC 5545 RRULE and -PT30M VALARM', () => {
  const ics = generateWorkoutCalendarIcs(
    {
      workout_time: '18:30',
      workout_days: [1, 3, 5],
      timezone: 'Asia/Kolkata',
    },
    new Date(Date.UTC(2026, 11, 30, 12, 0, 0))
  );

  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('DTSTART;TZID=Asia/Kolkata:'));
  assert.ok(ics.includes('T183000'));
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('TRIGGER:-PT30M'));
  assert.ok(ics.includes('DESCRIPTION:Your BelieveFit workout starts in 30 minutes'));
  assert.ok(ics.includes('END:VALARM'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
