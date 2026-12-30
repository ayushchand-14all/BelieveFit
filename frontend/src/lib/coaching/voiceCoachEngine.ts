import type { VoiceCuePriority } from './coachingCues';

export const ERROR_PERSISTENCE_MS = 800;
export const NORMAL_COOLDOWN_MS = 4500;
export const HIGH_REPEAT_COOLDOWN_MS = 2500;
export const ISSUE_GAP_RESET_MS = 500;

export interface SpeakCueOptions {
  issueKey?: string;
  priority?: VoiceCuePriority;
  nowMs?: number;
  minPersistenceMs?: number;
  rate?: number;
  pitch?: number;
}

export interface EvaluateCueOptions extends SpeakCueOptions {
  isMuted?: boolean;
}

export interface VoiceCueDecision {
  shouldSpeak: boolean;
  cancelCurrent: boolean;
  priority: VoiceCuePriority;
  issueKey: string;
  message: string;
  reason:
    | 'speak'
    | 'muted'
    | 'empty'
    | 'persisting'
    | 'cooldown'
    | 'speaking'
    | 'already-speaking-same';
}

interface IssueTrackState {
  firstSeenMs: number;
  lastSeenMs: number;
}

/**
 * Pure TypeScript voice coaching scheduler enforcing:
 * - Minimum persistence (>= 800ms) before speaking a cue (filters jitter).
 * - Cooldown (>= 4500ms) between normal-priority cues without interrupting active speech.
 * - Safety override for high-priority cues: cancels lower-priority speech immediately once
 *   persisted, while respecting a >= 2500ms repeat cooldown for the same safety alert.
 */
export class VoiceCoachEngine {
  private issueTracking = new Map<string, IssueTrackState>();
  private lastNormalSpokenAtMs: number | null = null;
  private lastAnySpokenAtMs: number | null = null;
  private lastIssueSpokenAtMs = new Map<string, number>();
  private isSpeaking = false;
  private activePriority: VoiceCuePriority | null = null;
  private activeIssueKey: string | null = null;

  syncActiveIssues(activeKeys: Iterable<string>, nowMs = Date.now()): void {
    const activeSet = new Set<string>();
    for (const rawKey of activeKeys) {
      const key = rawKey.trim();
      if (key) {
        activeSet.add(key);
      }
    }

    for (const key of Array.from(this.issueTracking.keys())) {
      if (!activeSet.has(key)) {
        this.issueTracking.delete(key);
      }
    }

    for (const key of activeSet) {
      const existing = this.issueTracking.get(key);
      if (
        !existing ||
        nowMs < existing.lastSeenMs ||
        nowMs - existing.lastSeenMs > ISSUE_GAP_RESET_MS
      ) {
        this.issueTracking.set(key, { firstSeenMs: nowMs, lastSeenMs: nowMs });
      } else {
        existing.lastSeenMs = nowMs;
      }
    }
  }

  markSpeakingEnd(): void {
    this.isSpeaking = false;
    this.activePriority = null;
    this.activeIssueKey = null;
  }

  reset(clearCooldowns = false): void {
    this.issueTracking.clear();
    this.markSpeakingEnd();
    if (clearCooldowns) {
      this.lastNormalSpokenAtMs = null;
      this.lastAnySpokenAtMs = null;
      this.lastIssueSpokenAtMs.clear();
    }
  }

  evaluate(message: string, options: EvaluateCueOptions = {}): VoiceCueDecision {
    const trimmed = message.trim();
    const priority: VoiceCuePriority = options.priority ?? 'normal';
    const issueKey = (options.issueKey ?? trimmed).trim();
    const nowMs = options.nowMs ?? Date.now();
    const minPersistenceMs = options.minPersistenceMs ?? ERROR_PERSISTENCE_MS;

    if (options.isMuted) {
      return {
        shouldSpeak: false,
        cancelCurrent: false,
        priority,
        issueKey,
        message: trimmed,
        reason: 'muted',
      };
    }

    if (!trimmed) {
      return {
        shouldSpeak: false,
        cancelCurrent: false,
        priority,
        issueKey,
        message: trimmed,
        reason: 'empty',
      };
    }

    let tracked = this.issueTracking.get(issueKey);
    if (
      !tracked ||
      nowMs < tracked.lastSeenMs ||
      nowMs - tracked.lastSeenMs > ISSUE_GAP_RESET_MS
    ) {
      tracked = { firstSeenMs: nowMs, lastSeenMs: nowMs };
      this.issueTracking.set(issueKey, tracked);
    } else {
      tracked.lastSeenMs = nowMs;
    }

    if (nowMs - tracked.firstSeenMs < minPersistenceMs) {
      return {
        shouldSpeak: false,
        cancelCurrent: false,
        priority,
        issueKey,
        message: trimmed,
        reason: 'persisting',
      };
    }

    if (priority === 'high') {
      if (
        this.isSpeaking &&
        this.activePriority === 'high' &&
        this.activeIssueKey === issueKey
      ) {
        return {
          shouldSpeak: false,
          cancelCurrent: false,
          priority,
          issueKey,
          message: trimmed,
          reason: 'already-speaking-same',
        };
      }

      const lastHighAt = this.lastIssueSpokenAtMs.get(issueKey);
      if (
        lastHighAt !== undefined &&
        nowMs >= lastHighAt &&
        nowMs - lastHighAt < HIGH_REPEAT_COOLDOWN_MS
      ) {
        return {
          shouldSpeak: false,
          cancelCurrent: false,
          priority,
          issueKey,
          message: trimmed,
          reason: 'cooldown',
        };
      }

      const cancelCurrent = this.isSpeaking;
      this.isSpeaking = true;
      this.activePriority = 'high';
      this.activeIssueKey = issueKey;
      this.lastAnySpokenAtMs = nowMs;
      this.lastIssueSpokenAtMs.set(issueKey, nowMs);

      return {
        shouldSpeak: true,
        cancelCurrent,
        priority,
        issueKey,
        message: trimmed,
        reason: 'speak',
      };
    }

    if (this.isSpeaking) {
      return {
        shouldSpeak: false,
        cancelCurrent: false,
        priority,
        issueKey,
        message: trimmed,
        reason: 'speaking',
      };
    }

    const lastCooldownBase = this.lastAnySpokenAtMs ?? this.lastNormalSpokenAtMs;
    if (
      lastCooldownBase !== null &&
      nowMs >= lastCooldownBase &&
      nowMs - lastCooldownBase < NORMAL_COOLDOWN_MS
    ) {
      return {
        shouldSpeak: false,
        cancelCurrent: false,
        priority,
        issueKey,
        message: trimmed,
        reason: 'cooldown',
      };
    }

    this.isSpeaking = true;
    this.activePriority = 'normal';
    this.activeIssueKey = issueKey;
    this.lastNormalSpokenAtMs = nowMs;
    this.lastAnySpokenAtMs = nowMs;
    this.lastIssueSpokenAtMs.set(issueKey, nowMs);

    return {
      shouldSpeak: true,
      cancelCurrent: false,
      priority,
      issueKey,
      message: trimmed,
      reason: 'speak',
    };
  }
}
