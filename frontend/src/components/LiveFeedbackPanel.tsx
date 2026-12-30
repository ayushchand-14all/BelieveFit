import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatTimestampPrecise,
  formatTimestampSec,
  type FormStatus,
  type JointAngleReadout,
  type MistakeFeedItem,
} from '../lib/coaching/coachingCues';
import type { TimelineEvent } from '../lib/coaching/timelineSync';

export interface LiveFeedbackPanelProps {
  mode: 'live' | 'video-sync';
  formStatus: FormStatus;
  formScore: number | null;
  formScoreLabel?: string;
  formScoreColorClass?: string;
  metricMode: 'reps' | 'hold';
  repCount: number;
  holdDurationMs: number;
  recommendedTarget?: string;
  confidenceLabel: string;
  confidencePercent: number;
  jointAngles: JointAngleReadout[];
  activeCueText: string;
  activeCueSeverity?: FormStatus;
  activeCueJoint?: string | null;
  isVoiceMuted: boolean;
  isVoiceSupported: boolean;
  onToggleVoiceMute: () => void;
  mistakeFeed?: MistakeFeedItem[];
  timelineEvents?: TimelineEvent[];
  currentTimeSec?: number;
  onSeekToTime?: (timeSec: number) => void;
  footerControls?: ReactNode;
  className?: string;
}

const MAX_VISIBLE_FEED_ITEMS = 40;

const STATUS_BADGE_CONFIG: Record<
  FormStatus,
  { label: string; className: string; dotColor: string }
> = {
  good: {
    label: 'Good Form',
    className:
      'border-[#6ee787]/40 bg-[#6ee787]/12 text-emerald-700 dark:text-[#6ee787]',
    dotColor: 'bg-[#6ee787]',
  },
  warning: {
    label: 'Needs Adjustment',
    className:
      'border-[#fbbf24]/45 bg-[#fbbf24]/14 text-amber-800 dark:text-[#fbbf24]',
    dotColor: 'bg-[#fbbf24]',
  },
  high: {
    label: 'Form Alert',
    className:
      'border-[#f87171]/45 bg-[#f87171]/14 text-rose-700 dark:text-[#f87171]',
    dotColor: 'bg-[#f87171]',
  },
};

function getCueCardClasses(severity: FormStatus): string {
  if (severity === 'high') {
    return 'border-[#f87171]/45 bg-[#f87171]/10 dark:bg-[#f87171]/12';
  }
  if (severity === 'warning') {
    return 'border-[#fbbf24]/45 bg-[#fbbf24]/10 dark:bg-[#fbbf24]/12';
  }
  return 'border-[#6ee787]/35 bg-[#6ee787]/8 dark:bg-[#6ee787]/10';
}

function getAngleCardClasses(status: FormStatus): string {
  if (status === 'high') {
    return 'border-[#f87171]/40 bg-[#f87171]/8 text-rose-700 dark:text-[#f87171]';
  }
  if (status === 'warning') {
    return 'border-[#fbbf24]/40 bg-[#fbbf24]/8 text-amber-800 dark:text-[#fbbf24]';
  }
  return 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-white';
}

function StatusIcon({ status, className }: { status: FormStatus; className?: string }) {
  if (status === 'high') {
    return <ShieldAlert className={className} aria-hidden="true" />;
  }
  if (status === 'warning') {
    return <AlertTriangle className={className} aria-hidden="true" />;
  }
  return <CheckCircle2 className={className} aria-hidden="true" />;
}

export function LiveFeedbackPanel({
  mode,
  formStatus,
  formScore,
  formScoreLabel,
  formScoreColorClass,
  metricMode,
  repCount,
  holdDurationMs,
  recommendedTarget,
  confidenceLabel,
  confidencePercent,
  jointAngles,
  activeCueText,
  activeCueSeverity,
  activeCueJoint,
  isVoiceMuted,
  isVoiceSupported,
  onToggleVoiceMute,
  mistakeFeed = [],
  timelineEvents = [],
  currentTimeSec = 0,
  onSeekToTime,
  footerControls,
  className = '',
}: LiveFeedbackPanelProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastActiveIndexRef = useRef<number>(-1);
  const lastLiveItemIdRef = useRef<string | null>(null);

  const badge = STATUS_BADGE_CONFIG[formStatus];
  const cueSeverity = activeCueSeverity ?? formStatus;

  const visibleFeed = useMemo(
    () => mistakeFeed.slice(-MAX_VISIBLE_FEED_ITEMS),
    [mistakeFeed]
  );

  const lastLiveItemId = visibleFeed.length > 0 ? visibleFeed[visibleFeed.length - 1].id : null;

  const activeTimelineIndices = useMemo(() => {
    if (mode !== 'video-sync' || !Number.isFinite(currentTimeSec)) {
      return [] as number[];
    }
    const indices: number[] = [];
    for (let i = 0; i < timelineEvents.length; i += 1) {
      const ev = timelineEvents[i];
      if (ev.start <= currentTimeSec && currentTimeSec <= ev.end) {
        indices.push(i);
      }
    }
    return indices;
  }, [mode, timelineEvents, currentTimeSec]);

  const activeTimelineSet = useMemo(
    () => new Set<number>(activeTimelineIndices),
    [activeTimelineIndices]
  );

  const primaryActiveIndex = activeTimelineIndices.length > 0 ? activeTimelineIndices[0] : -1;

  // Smoothly scroll rolling live mistake feed inside its own container without jumping the page.
  useEffect(() => {
    if (mode !== 'live') {
      lastLiveItemIdRef.current = null;
      return;
    }
    const container = scrollContainerRef.current;
    if (!container || lastLiveItemId === null) {
      lastLiveItemIdRef.current = lastLiveItemId;
      return;
    }
    if (lastLiveItemId !== lastLiveItemIdRef.current) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth',
      });
      lastLiveItemIdRef.current = lastLiveItemId;
    }
  }, [mode, lastLiveItemId]);

  // Smoothly scroll newly active synchronized timeline event inside its container only.
  useEffect(() => {
    if (mode !== 'video-sync') {
      lastActiveIndexRef.current = -1;
      return;
    }
    if (primaryActiveIndex < 0 || primaryActiveIndex === lastActiveIndexRef.current) {
      lastActiveIndexRef.current = primaryActiveIndex;
      return;
    }
    lastActiveIndexRef.current = primaryActiveIndex;
    const container = scrollContainerRef.current;
    const item = itemRefs.current[primaryActiveIndex];
    if (!container || !item) {
      return;
    }
    const itemTop = item.offsetTop;
    const itemBottom = itemTop + item.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (itemTop < viewTop || itemBottom > viewBottom) {
      const targetTop = Math.max(0, itemTop - container.clientHeight / 2 + item.offsetHeight / 2);
      container.scrollTo({
        top: targetTop,
        behavior: 'smooth',
      });
    }
  }, [mode, primaryActiveIndex]);

  const voiceTitle = !isVoiceSupported
    ? 'Voice coach unavailable in this browser'
    : isVoiceMuted
      ? 'Unmute voice coach'
      : 'Mute voice coach';

  return (
    <aside
      aria-label="Live coaching feedback panel"
      className={`flex flex-col gap-4 justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-5 sm:p-6 ${className}`}
    >
      <div className="flex flex-col gap-4 min-h-0 flex-1">
        {/* Header: Live Status Badge + Voice Coach Toggle */}
        <div className="flex items-center justify-between gap-3">
          <span
            data-testid="live-status-badge"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide font-display uppercase ${badge.className}`}
          >
            <span className={`h-2 w-2 rounded-full ${badge.dotColor}`} aria-hidden="true" />
            {badge.label}
          </span>

          <button
            type="button"
            data-testid="voice-coach-toggle"
            onClick={onToggleVoiceMute}
            disabled={!isVoiceSupported}
            aria-pressed={!isVoiceMuted && isVoiceSupported}
            aria-label={voiceTitle}
            title={voiceTitle}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              isVoiceMuted || !isVoiceSupported
                ? 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900/70 text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                : 'border-[#4cc9f0]/45 bg-[#4cc9f0]/12 text-sky-700 dark:text-[#4cc9f0] hover:bg-[#4cc9f0]/20'
            }`}
          >
            {isVoiceMuted || !isVoiceSupported ? (
              <>
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Voice On</span>
              </>
            )}
          </button>
        </div>

        {/* Compact Score / Reps / Confidence Telemetry Row */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Form Score</p>
              <p
                data-testid="live-form-score"
                className="mt-0.5 font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white leading-tight"
              >
                {formScore !== null ? formScore : '—'}
              </p>
              {formScoreLabel && (
                <p
                  className={`mt-0.5 text-[11px] font-medium truncate ${
                    formScoreColorClass ?? 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {formScoreLabel}
                </p>
              )}
            </div>

            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {metricMode === 'hold' ? 'Hold Time' : 'Reps'}
              </p>
              <p
                key={metricMode === 'hold' ? 'hold' : `rep-${repCount}`}
                data-testid="live-rep-count"
                className={`mt-0.5 inline-block font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white leading-tight ${
                  metricMode === 'reps' && repCount > 0 ? 'animate-bf-rep-pop' : ''
                }`}
              >
                {metricMode === 'hold'
                  ? `${(holdDurationMs / 1000).toFixed(1)}s`
                  : `${repCount}`}
              </p>
              {recommendedTarget && (
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Target {recommendedTarget}
                </p>
              )}
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800/80 pt-2.5 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Activity className="h-3.5 w-3.5 text-[#4cc9f0]" aria-hidden="true" />
              Analysis Confidence
            </span>
            <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
              {confidenceLabel} · {confidencePercent}%
            </span>
          </div>
        </div>

        {/* Active Correction Cue Card */}
        <div className={`rounded-xl border p-3.5 transition-colors ${getCueCardClasses(cueSeverity)}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider font-display text-slate-600 dark:text-slate-300">
              <StatusIcon
                status={cueSeverity}
                className={`h-3.5 w-3.5 ${
                  cueSeverity === 'high'
                    ? 'text-rose-600 dark:text-[#f87171]'
                    : cueSeverity === 'warning'
                      ? 'text-amber-600 dark:text-[#fbbf24]'
                      : 'text-emerald-600 dark:text-[#6ee787]'
                }`}
              />
              Active Feedback
            </span>
            {activeCueJoint && (
              <span className="rounded-md bg-white/70 dark:bg-slate-950/60 px-2 py-0.5 text-[10px] font-medium capitalize text-slate-700 dark:text-slate-300">
                {activeCueJoint}
              </span>
            )}
          </div>
          <p
            data-testid="live-feedback"
            className="mt-1.5 text-sm font-medium leading-snug text-slate-900 dark:text-slate-100"
          >
            {activeCueText}
          </p>
        </div>

        {/* Real-time Joint Angle Readouts Grid */}
        {jointAngles.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider font-display text-slate-500 dark:text-slate-400">
              Joint Angles &amp; Metrics
            </p>
            <div className="grid grid-cols-3 gap-2">
              {jointAngles.map((item) => (
                <div
                  key={item.label}
                  className={`rounded-xl border p-2 text-center transition-colors ${getAngleCardClasses(
                    item.status
                  )}`}
                >
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {item.label}
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-xs font-semibold">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Rolling Mistake Feed ('live') OR Synchronized Timeline ('video-sync') */}
        <div className="flex flex-col gap-2 min-h-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider font-display text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5 text-[#4cc9f0]" aria-hidden="true" />
              {mode === 'video-sync' ? 'Feedback Timeline' : 'Mistake Feed'}
            </p>
            <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              {mode === 'video-sync'
                ? `${timelineEvents.length} events`
                : `${visibleFeed.length} logged`}
            </span>
          </div>

          <div
            ref={scrollContainerRef}
            className="relative max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/35 p-2 space-y-1.5"
          >
            {mode === 'live' ? (
              visibleFeed.length === 0 ? (
                <div className="py-6 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
                  No form issues logged yet. Keep moving smoothly.
                </div>
              ) : (
                visibleFeed.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-lg border px-2.5 py-2 text-xs ${
                      item.severity === 'high'
                        ? 'border-[#f87171]/35 bg-[#f87171]/8 dark:bg-[#f87171]/10'
                        : 'border-[#fbbf24]/35 bg-[#fbbf24]/8 dark:bg-[#fbbf24]/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium capitalize text-slate-900 dark:text-slate-100">
                        <StatusIcon
                          status={item.severity}
                          className={`h-3.5 w-3.5 shrink-0 ${
                            item.severity === 'high'
                              ? 'text-rose-600 dark:text-[#f87171]'
                              : 'text-amber-600 dark:text-[#fbbf24]'
                          }`}
                        />
                        {item.joint}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {formatTimestampPrecise(item.timestampSec)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300 leading-snug">
                      {item.cue}
                    </p>
                  </div>
                ))
              )
            ) : timelineEvents.length === 0 ? (
              <div className="py-6 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
                No timed form issues recorded for this video.
              </div>
            ) : (
              timelineEvents.map((event, idx) => {
                const isActive = activeTimelineSet.has(idx);
                const isHigh = event.severity === 'high';
                return (
                  <button
                    key={`${event.start}-${event.end}-${event.joint}-${idx}`}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => onSeekToTime?.(event.start)}
                    aria-current={isActive ? 'time' : undefined}
                    className={`w-full text-left rounded-lg border px-2.5 py-2 text-xs transition-all cursor-pointer ${
                      isActive
                        ? isHigh
                          ? 'border-[#f87171] bg-[#f87171]/16 ring-1 ring-[#f87171]/50'
                          : 'border-[#fbbf24] bg-[#fbbf24]/16 ring-1 ring-[#fbbf24]/50'
                        : isHigh
                          ? 'border-[#f87171]/25 bg-white/80 dark:bg-slate-900/60 hover:border-[#f87171]/55'
                          : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 hover:border-[#4cc9f0]/55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium capitalize text-slate-900 dark:text-slate-100">
                        <StatusIcon
                          status={event.severity}
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isHigh
                              ? 'text-rose-600 dark:text-[#f87171]'
                              : 'text-amber-600 dark:text-[#fbbf24]'
                          }`}
                        />
                        {event.joint}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-sky-700 dark:text-[#4cc9f0]">
                        {formatTimestampSec(event.start)}–{formatTimestampSec(event.end)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300 leading-snug">
                      {event.cue}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Optional Footer Controls Slot */}
      {footerControls && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex gap-3">
          {footerControls}
        </div>
      )}
    </aside>
  );
}
