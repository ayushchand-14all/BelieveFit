export interface TimelineEvent {
  start: number;
  end: number;
  joint: string;
  issue: string;
  severity: 'warning' | 'high';
  cue: string;
}

export interface TimelineRecorderOptions {
  minDurationSec?: number;
  maxGapSec?: number;
}

export interface RecorderIssueInput {
  code?: string;
  joint: string;
  issue: string;
  severity: 'warning' | 'high';
  cue: string;
}

const DEFAULT_MIN_DURATION_SEC = 0.4;
const DEFAULT_MAX_GAP_SEC = 0.45;

function roundSec(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function normalizeSeverity(raw: unknown): 'warning' | 'high' {
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (lower === 'high' || lower === 'alert') {
      return 'high';
    }
  }
  return 'warning';
}

function sortTimelineEvents(events: TimelineEvent[]): TimelineEvent[] {
  return events.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.end !== b.end) return a.end - b.end;
    if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
    return a.issue.localeCompare(b.issue);
  });
}

export function normalizeTimelineEvents(raw: unknown): TimelineEvent[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const normalized: TimelineEvent[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    const rawStart = Number(candidate.start);
    const rawEnd = Number(candidate.end);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) {
      continue;
    }

    const start = roundSec(Math.max(0, Math.min(rawStart, rawEnd)));
    const end = roundSec(Math.max(0, Math.max(rawStart, rawEnd)));

    const issueText = typeof candidate.issue === 'string' ? candidate.issue.trim() : '';
    const cueText = typeof candidate.cue === 'string' ? candidate.cue.trim() : '';
    if (!issueText && !cueText) {
      continue;
    }

    const jointText = typeof candidate.joint === 'string' && candidate.joint.trim()
      ? candidate.joint.trim()
      : 'form';

    normalized.push({
      start,
      end,
      joint: jointText,
      issue: issueText || cueText,
      severity: normalizeSeverity(candidate.severity),
      cue: cueText || issueText,
    });
  }

  return sortTimelineEvents(normalized);
}

export function findActiveTimelineEvents(
  events: readonly TimelineEvent[],
  currentTimeSec: number
): TimelineEvent[] {
  if (!Number.isFinite(currentTimeSec)) {
    return [];
  }
  return events.filter(
    (event) => event.start <= currentTimeSec && currentTimeSec <= event.end
  );
}

export function getPrimaryActiveTimelineEvent(
  events: readonly TimelineEvent[],
  currentTimeSec: number
): TimelineEvent | null {
  const active = findActiveTimelineEvents(events, currentTimeSec);
  if (active.length === 0) {
    return null;
  }
  active.sort((a, b) => {
    if (a.severity !== b.severity) {
      return a.severity === 'high' ? -1 : 1;
    }
    return b.start - a.start;
  });
  return active[0];
}

export class ClientTimelineRecorder {
  private minDurationSec: number;
  private maxGapSec: number;
  private openEvents = new Map<string, TimelineEvent>();
  private closedEvents: TimelineEvent[] = [];

  constructor(options: TimelineRecorderOptions = {}) {
    this.minDurationSec =
      options.minDurationSec !== undefined && Number.isFinite(options.minDurationSec)
        ? Math.max(0, options.minDurationSec)
        : DEFAULT_MIN_DURATION_SEC;
    this.maxGapSec =
      options.maxGapSec !== undefined && Number.isFinite(options.maxGapSec)
        ? Math.max(0, options.maxGapSec)
        : DEFAULT_MAX_GAP_SEC;
  }

  private commitIfValid(event: TimelineEvent): void {
    if (event.end - event.start >= this.minDurationSec) {
      this.closedEvents.push({
        ...event,
        start: roundSec(event.start),
        end: roundSec(event.end),
      });
    }
  }

  record(videoTimeSec: number, issues: readonly RecorderIssueInput[]): void {
    if (!Number.isFinite(videoTimeSec) || videoTimeSec < 0) {
      return;
    }

    for (const [key, open] of Array.from(this.openEvents.entries())) {
      if (videoTimeSec < open.end - this.maxGapSec || videoTimeSec - open.end > this.maxGapSec) {
        this.commitIfValid(open);
        this.openEvents.delete(key);
      }
    }

    for (const issue of issues) {
      const issueText = issue.issue.trim();
      const cueText = issue.cue.trim();
      if (!issueText && !cueText) {
        continue;
      }
      const jointText = issue.joint.trim() || 'form';
      const key = issue.code?.trim() || `${jointText}:${issueText || cueText}`;
      const existing = this.openEvents.get(key);

      if (
        existing &&
        videoTimeSec >= existing.start &&
        videoTimeSec - existing.end <= this.maxGapSec
      ) {
        existing.end = Math.max(existing.end, videoTimeSec);
        if (issue.severity === 'high' && existing.severity !== 'high') {
          existing.severity = 'high';
          if (cueText) existing.cue = cueText;
          if (issueText) existing.issue = issueText;
        }
      } else {
        if (existing) {
          this.commitIfValid(existing);
        }
        this.openEvents.set(key, {
          start: videoTimeSec,
          end: videoTimeSec,
          joint: jointText,
          issue: issueText || cueText,
          severity: issue.severity,
          cue: cueText || issueText,
        });
      }
    }
  }

  getEvents(includeOpen = false): TimelineEvent[] {
    const combined: TimelineEvent[] = this.closedEvents.map((event) => ({ ...event }));
    if (includeOpen) {
      for (const open of this.openEvents.values()) {
        if (open.end - open.start >= this.minDurationSec) {
          combined.push({
            ...open,
            start: roundSec(open.start),
            end: roundSec(open.end),
          });
        }
      }
    }
    return sortTimelineEvents(combined);
  }

  finalize(): TimelineEvent[] {
    for (const open of this.openEvents.values()) {
      this.commitIfValid(open);
    }
    this.openEvents.clear();
    return this.getEvents(false);
  }

  reset(): void {
    this.openEvents.clear();
    this.closedEvents = [];
  }
}
