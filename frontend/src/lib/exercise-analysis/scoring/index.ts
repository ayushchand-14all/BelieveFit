import { clamp } from '../geometry';

export interface ScoreComponent {
  key: string;
  label: string;
  weight: number; // relative or percentage weight
  score: number; // 0-100
}

export type ScoreBand =
  | 'excellent'
  | 'good'
  | 'needs-attention'
  | 'needs-improvement'
  | 'insufficient';

export interface ScoreBandInfo {
  band: ScoreBand;
  label: string;
  colorClass: string;
  hex: string;
}

export interface FeedbackCandidate {
  code: string;
  message: string;
  severity: 'info' | 'attention' | 'alert';
}

export interface ActiveFeedbackItem extends FeedbackCandidate {
  sinceMs: number;
  lastSeenMs: number;
}

/**
 * Computes a transparent 0-100 weighted form score from valid components.
 * Weights are automatically normalized across the provided components.
 */
export function computeWeightedScore(components: ScoreComponent[]): number {
  const valid = components.filter((c) => Number.isFinite(c.score) && c.weight > 0);
  if (valid.length === 0) {
    return 0;
  }
  const totalWeight = valid.reduce((acc, c) => acc + c.weight, 0);
  if (totalWeight <= 0) {
    return 0;
  }
  const weightedSum = valid.reduce((acc, c) => acc + clamp(c.score, 0, 100) * c.weight, 0);
  return Math.round(clamp(weightedSum / totalWeight, 0, 100));
}

/**
 * Returns non-judgmental technical coaching band labels paired with accessible colors.
 */
export function classifyFormScore(score: number | null): ScoreBandInfo {
  if (score === null || !Number.isFinite(score)) {
    return {
      band: 'insufficient',
      label: 'Form score unavailable',
      colorClass: 'text-slate-400',
      hex: '#94a3b8',
    };
  }
  if (score >= 90) {
    return {
      band: 'excellent',
      label: 'Excellent technical consistency',
      colorClass: 'text-emerald-400',
      hex: '#6ee787',
    };
  }
  if (score >= 75) {
    return {
      band: 'good',
      label: 'Good',
      colorClass: 'text-cyan-400',
      hex: '#4cc9f0',
    };
  }
  if (score >= 60) {
    return {
      band: 'needs-attention',
      label: 'Needs attention',
      colorClass: 'text-amber-400',
      hex: '#fbbf24',
    };
  }
  if (score >= 40) {
    return {
      band: 'needs-improvement',
      label: 'Needs improvement',
      colorClass: 'text-orange-400',
      hex: '#fb923c',
    };
  }
  return {
    band: 'insufficient',
    label: 'Insufficiently detected form',
    colorClass: 'text-rose-400',
    hex: '#f87171',
  };
}

export function classifyConfidence(confidence: number): {
  label: 'High' | 'Moderate' | 'Low';
  percent: number;
  hex: string;
} {
  const percent = Math.round(clamp(confidence * 100, 0, 100));
  if (percent >= 80) {
    return { label: 'High', percent, hex: '#6ee787' };
  }
  if (percent >= 65) {
    return { label: 'Moderate', percent, hex: '#fbbf24' };
  }
  return { label: 'Low', percent, hex: '#f87171' };
}

/**
 * Prevents live coaching feedback from flashing frame-to-frame.
 * A cue only becomes active after persisting for `persistenceMs` (default 380ms),
 * and remains smoothly displayed until `clearCooldownMs` (default 900ms) after clearing.
 */
export class FeedbackDebouncer {
  private persistenceMs: number;
  private clearCooldownMs: number;
  private pending = new Map<string, { candidate: FeedbackCandidate; firstSeenMs: number }>();
  private active = new Map<string, ActiveFeedbackItem>();

  constructor(persistenceMs = 380, clearCooldownMs = 900) {
    this.persistenceMs = persistenceMs;
    this.clearCooldownMs = clearCooldownMs;
  }

  reset(): void {
    this.pending.clear();
    this.active.clear();
  }

  update(candidates: FeedbackCandidate[], timestampMs: number): ActiveFeedbackItem[] {
    const seenCodes = new Set<string>();

    for (const candidate of candidates) {
      seenCodes.add(candidate.code);
      const existingActive = this.active.get(candidate.code);
      if (existingActive) {
        existingActive.lastSeenMs = timestampMs;
        existingActive.message = candidate.message;
        existingActive.severity = candidate.severity;
        continue;
      }

      const existingPending = this.pending.get(candidate.code);
      if (!existingPending) {
        this.pending.set(candidate.code, { candidate, firstSeenMs: timestampMs });
      } else if (timestampMs - existingPending.firstSeenMs >= this.persistenceMs) {
        this.active.set(candidate.code, {
          ...candidate,
          sinceMs: existingPending.firstSeenMs,
          lastSeenMs: timestampMs,
        });
        this.pending.delete(candidate.code);
      }
    }

    for (const code of Array.from(this.pending.keys())) {
      if (!seenCodes.has(code)) {
        this.pending.delete(code);
      }
    }

    for (const [code, item] of Array.from(this.active.entries())) {
      if (!seenCodes.has(code) && timestampMs - item.lastSeenMs >= this.clearCooldownMs) {
        this.active.delete(code);
      }
    }

    return Array.from(this.active.values()).sort((a, b) => {
      const rank = { alert: 0, attention: 1, info: 2 };
      return rank[a.severity] - rank[b.severity];
    });
  }
}
