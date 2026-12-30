import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildJointAngleReadouts,
  deriveFormStatus,
  formatTimestampPrecise,
  formatTimestampSec,
  getCoachingFeedbackMeta,
} from './coachingCues';
import {
  ERROR_PERSISTENCE_MS,
  HIGH_REPEAT_COOLDOWN_MS,
  ISSUE_GAP_RESET_MS,
  NORMAL_COOLDOWN_MS,
  VoiceCoachEngine,
} from './voiceCoachEngine';
import {
  ClientTimelineRecorder,
  findActiveTimelineEvents,
  getPrimaryActiveTimelineEvent,
  normalizeTimelineEvents,
} from './timelineSync';

/* -------------------------------------------------------------------------- */
/* VoiceCoachEngine                                                           */
/* -------------------------------------------------------------------------- */

test('VoiceCoachEngine requires 800ms persistence and ignores single-frame jitter', () => {
  const engine = new VoiceCoachEngine();

  // First sighting at t = 0
  const d1 = engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    priority: 'normal',
    nowMs: 0,
  });
  assert.equal(d1.shouldSpeak, false);
  assert.equal(d1.reason, 'persisting');

  // Continuous sightings within gap threshold, still under 800ms at t = 799
  assert.equal(
    engine.evaluate('Go slightly deeper', {
      issueKey: 'squat-depth',
      priority: 'normal',
      nowMs: 400,
    }).shouldSpeak,
    false
  );
  const d2 = engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    priority: 'normal',
    nowMs: ERROR_PERSISTENCE_MS - 1,
  });
  assert.equal(d2.shouldSpeak, false);
  assert.equal(d2.reason, 'persisting');

  // Clears via syncActiveIssues before reaching 800ms
  engine.syncActiveIssues([], 850);

  // Re-appears at t = 900 -> timer must have reset
  const d3 = engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    priority: 'normal',
    nowMs: 900,
  });
  assert.equal(d3.shouldSpeak, false);
  assert.equal(d3.reason, 'persisting');

  assert.equal(
    engine.evaluate('Go slightly deeper', {
      issueKey: 'squat-depth',
      priority: 'normal',
      nowMs: 1300,
    }).shouldSpeak,
    false
  );

  // Persists >= 800ms at t = 1700
  const d4 = engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    priority: 'normal',
    nowMs: 1700,
  });
  assert.equal(d4.shouldSpeak, true);
  assert.equal(d4.cancelCurrent, false);
  assert.equal(d4.reason, 'speak');
});

test('VoiceCoachEngine resets persistence after gap > ISSUE_GAP_RESET_MS (500ms)', () => {
  const engine = new VoiceCoachEngine();

  assert.equal(
    engine.evaluate('Control the descent', { issueKey: 'situp-speed', nowMs: 1000 }).shouldSpeak,
    false
  );
  // Brief gap within 500ms keeps original firstSeenMs = 1000
  assert.equal(
    engine.evaluate('Control the descent', {
      issueKey: 'situp-speed',
      nowMs: 1000 + ISSUE_GAP_RESET_MS,
    }).shouldSpeak,
    false
  );

  // Gap > 500ms resets tracking window
  const afterResetStart = 1000 + ISSUE_GAP_RESET_MS + ISSUE_GAP_RESET_MS + 1;
  assert.equal(
    engine.evaluate('Control the descent', {
      issueKey: 'situp-speed',
      nowMs: afterResetStart,
    }).shouldSpeak,
    false
  );

  assert.equal(
    engine.evaluate('Control the descent', {
      issueKey: 'situp-speed',
      nowMs: afterResetStart + 400,
    }).shouldSpeak,
    false
  );
  assert.equal(
    engine.evaluate('Control the descent', {
      issueKey: 'situp-speed',
      nowMs: afterResetStart + ERROR_PERSISTENCE_MS,
    }).shouldSpeak,
    true
  );
});

test('VoiceCoachEngine enforces 4500ms normal cooldown and does not interrupt active speech', () => {
  const engine = new VoiceCoachEngine();

  engine.evaluate('Go slightly deeper', { issueKey: 'squat-depth', nowMs: 0 });
  engine.evaluate('Go slightly deeper', { issueKey: 'squat-depth', nowMs: 400 });
  const spoken = engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    nowMs: ERROR_PERSISTENCE_MS,
  });
  assert.equal(spoken.shouldSpeak, true);

  // Different normal cue persisted while first is still speaking -> blocked
  for (const t of [1000, 1400, 1800, 2200]) {
    const res = engine.evaluate('Keep both knees balanced', {
      issueKey: 'squat-symmetry',
      nowMs: t,
    });
    assert.equal(res.shouldSpeak, false);
  }
  const whileSpeaking = engine.evaluate('Keep both knees balanced', {
    issueKey: 'squat-symmetry',
    nowMs: 2600,
  });
  assert.equal(whileSpeaking.shouldSpeak, false);
  assert.equal(whileSpeaking.reason, 'speaking');

  // Speech finishes, test normal cooldown boundary (last spoken at t = 800, cooldown ends at 5300)
  engine.markSpeakingEnd();
  for (const t of [4400, 4800, 5200]) {
    engine.evaluate('Keep both knees balanced', {
      issueKey: 'squat-symmetry',
      nowMs: t,
    });
  }
  const tooSoon = engine.evaluate('Keep both knees balanced', {
    issueKey: 'squat-symmetry',
    nowMs: ERROR_PERSISTENCE_MS + NORMAL_COOLDOWN_MS - 1,
  });
  assert.equal(tooSoon.shouldSpeak, false);
  assert.equal(tooSoon.reason, 'cooldown');

  const allowed = engine.evaluate('Keep both knees balanced', {
    issueKey: 'squat-symmetry',
    nowMs: ERROR_PERSISTENCE_MS + NORMAL_COOLDOWN_MS,
  });
  assert.equal(allowed.shouldSpeak, true);
  assert.equal(allowed.cancelCurrent, false);
});

test('VoiceCoachEngine safety override cancels lower-priority speech and enforces 2500ms repeat cooldown', () => {
  const engine = new VoiceCoachEngine();

  // Start speaking a normal cue at t = 800
  engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    priority: 'normal',
    nowMs: 0,
  });
  engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    priority: 'normal',
    nowMs: 400,
  });
  assert.equal(
    engine.evaluate('Go slightly deeper', {
      issueKey: 'squat-depth',
      priority: 'normal',
      nowMs: 800,
    }).shouldSpeak,
    true
  );

  // High-priority cue starts at t = 900, persists until t = 1700 -> cancels normal cue!
  assert.equal(
    engine.evaluate('Keep your back straight', {
      issueKey: 'squat-torso',
      priority: 'high',
      nowMs: 900,
    }).shouldSpeak,
    false
  );
  const override = engine.evaluate('Keep your back straight', {
    issueKey: 'squat-torso',
    priority: 'high',
    nowMs: 1300,
  });
  assert.equal(override.shouldSpeak, false);

  const overrideSpeak = engine.evaluate('Keep your back straight', {
    issueKey: 'squat-torso',
    priority: 'high',
    nowMs: 1700,
  });
  assert.equal(overrideSpeak.shouldSpeak, true);
  assert.equal(overrideSpeak.cancelCurrent, true);
  assert.equal(overrideSpeak.priority, 'high');

  // While same high-priority alert is actively playing, do NOT cancel it
  const samePlaying = engine.evaluate('Keep your back straight', {
    issueKey: 'squat-torso',
    priority: 'high',
    nowMs: 2100,
  });
  assert.equal(samePlaying.shouldSpeak, false);
  assert.equal(samePlaying.cancelCurrent, false);
  assert.equal(samePlaying.reason, 'already-speaking-same');

  // Even after speech ends, repeat cooldown for same alert is 2500ms (ends at 4200)
  engine.markSpeakingEnd();
  for (const t of [2500, 2900, 3300, 3700, 4100]) {
    engine.evaluate('Keep your back straight', {
      issueKey: 'squat-torso',
      priority: 'high',
      nowMs: t,
    });
  }
  const repeatTooSoon = engine.evaluate('Keep your back straight', {
    issueKey: 'squat-torso',
    priority: 'high',
    nowMs: 1700 + HIGH_REPEAT_COOLDOWN_MS - 1,
  });
  assert.equal(repeatTooSoon.shouldSpeak, false);
  assert.equal(repeatTooSoon.reason, 'cooldown');

  const repeatAllowed = engine.evaluate('Keep your back straight', {
    issueKey: 'squat-torso',
    priority: 'high',
    nowMs: 1700 + HIGH_REPEAT_COOLDOWN_MS,
  });
  assert.equal(repeatAllowed.shouldSpeak, true);
});

test('VoiceCoachEngine respects mute state', () => {
  const engine = new VoiceCoachEngine();
  const decision = engine.evaluate('Keep your back straight', {
    issueKey: 'squat-torso',
    priority: 'high',
    nowMs: 2000,
    isMuted: true,
    minPersistenceMs: 0,
  });
  assert.equal(decision.shouldSpeak, false);
  assert.equal(decision.reason, 'muted');
});

test('VoiceCoachEngine recovers from stuck speaking state via markSpeakingEnd', () => {
  const engine = new VoiceCoachEngine();
  const first = engine.evaluate('Go slightly deeper', {
    issueKey: 'squat-depth',
    nowMs: 0,
    minPersistenceMs: 0,
  });
  assert.equal(first.shouldSpeak, true);

  // Without markSpeakingEnd(), a later normal cue stays blocked even after cooldown
  const blocked = engine.evaluate('Keep both knees balanced', {
    issueKey: 'squat-symmetry',
    nowMs: NORMAL_COOLDOWN_MS + 500,
    minPersistenceMs: 0,
  });
  assert.equal(blocked.shouldSpeak, false);
  assert.equal(blocked.reason, 'speaking');

  // After reconciling stuck speaking state, the normal cue speaks cleanly
  engine.markSpeakingEnd();
  const recovered = engine.evaluate('Keep both knees balanced', {
    issueKey: 'squat-symmetry',
    nowMs: NORMAL_COOLDOWN_MS + 501,
    minPersistenceMs: 0,
  });
  assert.equal(recovered.shouldSpeak, true);
  assert.equal(recovered.reason, 'speak');
});

/* -------------------------------------------------------------------------- */
/* coachingCues                                                               */
/* -------------------------------------------------------------------------- */

test('getCoachingFeedbackMeta filters info/camera-position and maps all 18 fault codes', () => {
  assert.equal(getCoachingFeedbackMeta('squat-good', 'Good form', 'info'), null);
  assert.equal(getCoachingFeedbackMeta('camera-position', 'Step back', 'alert'), null);

  const expectedCodes = [
    ['squat-depth', 'knee', 'warning', 'normal'],
    ['squat-torso', 'torso', 'high', 'high'],
    ['squat-knees', 'knee', 'high', 'high'],
    ['squat-symmetry', 'knee', 'warning', 'normal'],
    ['situp-speed', 'torso', 'warning', 'normal'],
    ['situp-rom', 'hip', 'warning', 'normal'],
    ['situp-control', 'torso', 'warning', 'normal'],
    ['deadlift-torso', 'torso', 'high', 'high'],
    ['deadlift-hinge', 'hip', 'warning', 'normal'],
    ['bench-symmetry', 'elbow', 'warning', 'normal'],
    ['bench-stack', 'wrist', 'high', 'high'],
    ['planche-elbow', 'elbow', 'high', 'high'],
    ['planche-hip-sag', 'hip', 'high', 'high'],
    ['planche-lean', 'shoulder', 'warning', 'normal'],
    ['fl-hip-drop', 'hip', 'high', 'high'],
    ['fl-knee', 'knee', 'warning', 'normal'],
    ['lsit-knee', 'knee', 'warning', 'normal'],
    ['lsit-legs', 'hip', 'warning', 'normal'],
  ] as const;

  for (const [code, joint, severity, priority] of expectedCodes) {
    const meta = getCoachingFeedbackMeta(code, 'fallback', 'attention');
    assert.ok(meta, `expected metadata for ${code}`);
    assert.equal(meta.joint, joint);
    assert.equal(meta.severity, severity);
    assert.equal(meta.priority, priority);
    assert.ok(meta.cue.length > 0);
  }

  // Unknown fallback
  const unknownAlert = getCoachingFeedbackMeta('custom-elbow-fault', 'Fix elbow flare', 'alert');
  assert.ok(unknownAlert);
  assert.equal(unknownAlert.joint, 'elbow');
  assert.equal(unknownAlert.severity, 'high');
  assert.equal(unknownAlert.priority, 'high');
});

test('deriveFormStatus, buildJointAngleReadouts, and timestamp formatters work cleanly', () => {
  const highMeta = getCoachingFeedbackMeta('squat-torso', '', 'attention')!;
  const warnMeta = getCoachingFeedbackMeta('squat-depth', '', 'attention')!;

  assert.equal(deriveFormStatus([highMeta, warnMeta], 90, false), 'high');
  assert.equal(deriveFormStatus([warnMeta], 90, false), 'warning');
  assert.equal(deriveFormStatus([], 90, true), 'warning');
  assert.equal(deriveFormStatus([], 55, false), 'high');
  assert.equal(deriveFormStatus([], 70, false), 'warning');
  assert.equal(deriveFormStatus([], 88, false), 'good');
  assert.equal(deriveFormStatus([], null, false), 'good');

  const readouts = buildJointAngleReadouts(
    { 'Knee Angle': '92°', 'Torso Lean': '18°', Symmetry: '94%' },
    [
      { label: 'Knee', valueDeg: 92.4, status: 'attention' },
      { label: 'Hip', valueDeg: 105.6, status: 'good' },
    ]
  );
  assert.deepEqual(readouts.map((r) => r.label), ['Knee', 'Hip', 'Torso Lean', 'Symmetry']);
  assert.equal(readouts[0].value, '92°');
  assert.equal(readouts[0].status, 'warning');

  assert.equal(formatTimestampSec(0), '0:00');
  assert.equal(formatTimestampSec(4.9), '0:04');
  assert.equal(formatTimestampSec(125), '2:05');
  assert.equal(formatTimestampSec(-3), '0:00');

  assert.equal(formatTimestampPrecise(4.23), '0:04.2');
  assert.equal(formatTimestampPrecise(59.99), '1:00.0');
  assert.equal(formatTimestampPrecise(Number.NaN), '0:00.0');
});

/* -------------------------------------------------------------------------- */
/* timelineSync                                                               */
/* -------------------------------------------------------------------------- */

test('normalizeTimelineEvents handles legacy, empty, and malformed inputs', () => {
  assert.deepEqual(normalizeTimelineEvents(undefined), []);
  assert.deepEqual(normalizeTimelineEvents(null), []);
  assert.deepEqual(normalizeTimelineEvents('bad'), []);
  assert.deepEqual(normalizeTimelineEvents([]), []);

  const events = normalizeTimelineEvents([
    null,
    { start: 'abc', end: 2, joint: 'knee', issue: 'Invalid', severity: 'warning', cue: 'Skip' },
    { start: 4.5, end: 3.0, joint: 'torso', issue: 'Back lean', severity: 'alert', cue: 'Keep your back straight' },
    { start: 1.0, end: 2.2, joint: 'knee', issue: 'Shallow depth', severity: 'warning', cue: 'Go slightly deeper' },
    { start: 8.0, end: 9.0, joint: 'hip', issue: '', cue: '' },
  ]);

  assert.equal(events.length, 2);
  assert.equal(events[0].start, 1);
  assert.equal(events[0].end, 2.2);
  assert.equal(events[0].severity, 'warning');
  assert.equal(events[1].start, 3);
  assert.equal(events[1].end, 4.5);
  assert.equal(events[1].severity, 'high');
});

test('findActiveTimelineEvents and getPrimaryActiveTimelineEvent match inclusive bounds and prefer high severity', () => {
  const events = normalizeTimelineEvents([
    { start: 2, end: 5, joint: 'knee', issue: 'Depth', severity: 'warning', cue: 'Go deeper' },
    { start: 3, end: 4, joint: 'torso', issue: 'Lean', severity: 'high', cue: 'Keep back straight' },
  ]);

  assert.equal(findActiveTimelineEvents(events, 1.9).length, 0);
  assert.equal(findActiveTimelineEvents(events, 2.0).length, 1);
  assert.equal(findActiveTimelineEvents(events, 3.5).length, 2);
  assert.equal(getPrimaryActiveTimelineEvent(events, 3.5)?.severity, 'high');
  assert.equal(getPrimaryActiveTimelineEvent(events, 5.0)?.joint, 'knee');
  assert.equal(getPrimaryActiveTimelineEvent(events, 5.1), null);
});

test('ClientTimelineRecorder merges detections, bridges small gaps, filters <0.4s noise, and escalates severity', () => {
  const recorder = new ClientTimelineRecorder();

  // Noise burst lasting only 0.2s -> filtered out
  recorder.record(1.0, [{ code: 'squat-depth', joint: 'knee', issue: 'Depth', severity: 'warning', cue: 'Go deeper' }]);
  recorder.record(1.2, [{ code: 'squat-depth', joint: 'knee', issue: 'Depth', severity: 'warning', cue: 'Go deeper' }]);

  // Gap > 0.45s closes noise burst
  recorder.record(2.0, []);
  assert.equal(recorder.getEvents(true).length, 0);

  // Sustained event with a 0.4s RAF gap (3.2 -> 3.6) bridged and severity escalated warning -> high
  recorder.record(3.0, [{ code: 'squat-torso', joint: 'torso', issue: 'Lean', severity: 'warning', cue: 'Keep back straight' }]);
  recorder.record(3.2, [{ code: 'squat-torso', joint: 'torso', issue: 'Lean', severity: 'warning', cue: 'Keep back straight' }]);
  recorder.record(3.4, []); // brief dropout frame
  recorder.record(3.6, [{ code: 'squat-torso', joint: 'torso', issue: 'Lean', severity: 'high', cue: 'Keep back straight' }]);

  assert.equal(recorder.getEvents(false).length, 0);
  assert.equal(recorder.getEvents(true).length, 1);

  const finalized = recorder.finalize();
  assert.equal(finalized.length, 1);
  assert.equal(finalized[0].start, 3);
  assert.equal(finalized[0].end, 3.6);
  assert.equal(finalized[0].severity, 'high');

  // Gap > 0.45s splits into a second separate event
  recorder.record(5.0, [{ code: 'squat-torso', joint: 'torso', issue: 'Lean', severity: 'warning', cue: 'Keep back straight' }]);
  recorder.record(5.5, []);
  recorder.record(5.7, [{ code: 'squat-torso', joint: 'torso', issue: 'Lean', severity: 'warning', cue: 'Keep back straight' }]);
  assert.equal(recorder.finalize().length, 1); // 5.0..5.0 was 0s noise, 5.7..5.7 was 0s noise

  recorder.reset();
  assert.deepEqual(recorder.getEvents(true), []);
});
