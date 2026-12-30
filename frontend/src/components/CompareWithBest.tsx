import React, { useEffect, useState } from 'react';
import { ArrowDownRight, Scale, Trophy } from 'lucide-react';
import {
  computeAngleDeltas,
  getPBClipSignedUrl,
  type PersonalBestRecord,
} from '../services/personalBests';

export interface CompareWithBestProps {
  exerciseName: string;
  todayScore: number;
  todayAngles: Record<string, number>;
  todayVideoUrl?: string | null;
  todayDominantFeedback?: string;
  personalBest: PersonalBestRecord;
}

/**
 * Surfaces when a session scores >= 10% below the user's Personal Best.
 * Shows exact score/angle deltas and, when a PB benchmark clip exists, renders a
 * side-by-side playback comparison against today's session.
 */
export const CompareWithBest: React.FC<CompareWithBestProps> = ({
  exerciseName,
  todayScore,
  todayAngles,
  todayVideoUrl,
  todayDominantFeedback,
  personalBest,
}) => {
  const [pbClipUrl, setPbClipUrl] = useState<string | null>(null);
  const [loadingClip, setLoadingClip] = useState(false);

  useEffect(() => {
    let active = true;
    if (!personalBest.clip_storage_path) {
      setPbClipUrl(null);
      return;
    }
    setLoadingClip(true);
    void getPBClipSignedUrl(personalBest.clip_storage_path)
      .then((url) => {
        if (active) {
          setPbClipUrl(url);
        }
      })
      .finally(() => {
        if (active) {
          setLoadingClip(false);
        }
      });
    return () => {
      active = false;
    };
  }, [personalBest.clip_storage_path]);

  const roundedToday = Math.round(todayScore);
  const roundedBest = Math.round(personalBest.best_score);
  const scoreDiff = roundedToday - roundedBest;
  const angleDeltas = computeAngleDeltas(todayAngles, personalBest.reference_angles);

  return (
    <section
      data-testid="compare-with-best"
      className="rounded-2xl border border-amber-500/35 bg-amber-500/5 dark:bg-[#131826] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-[#fbbf24]">
            <Scale className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Compare with Your Best
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Today&apos;s {exerciseName.toLowerCase()} form dipped below your saved benchmark.
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 font-mono-tabular text-xs font-semibold text-amber-800 dark:text-[#fbbf24]">
          <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
          Today {roundedToday}% vs. PB {roundedBest}% ({scoreDiff}%)
        </span>
      </div>

      {/* Angle / Metric Delta Grid */}
      {angleDeltas.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {angleDeltas.map((item) => (
            <div
              key={item.joint}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d16] p-3.5"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {item.label} Angle
              </p>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono-tabular">
                <span className="text-base font-semibold text-slate-900 dark:text-white">
                  {item.todayDeg !== null ? `${item.todayDeg}°` : '—'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  PB {item.bestDeg !== null ? `${item.bestDeg}°` : '—'}
                </span>
              </div>
              {item.deltaDeg !== null && (
                <p
                  className={`mt-1 font-mono-tabular text-[11px] font-medium ${
                    Math.abs(item.deltaDeg) >= 8
                      ? 'text-amber-600 dark:text-[#fbbf24]'
                      : 'text-emerald-600 dark:text-[#6ee787]'
                  }`}
                >
                  Δ {item.deltaDeg > 0 ? `+${item.deltaDeg}°` : `${item.deltaDeg}°`} from benchmark
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Side-by-side PB clip vs Today comparison */}
      {(pbClipUrl || loadingClip) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-[#6ee787]">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Personal Best Benchmark ({roundedBest}%)
            </p>
            <div className="aspect-video overflow-hidden rounded-xl border border-emerald-500/30 bg-[#070b14] flex items-center justify-center">
              {loadingClip ? (
                <span className="text-xs text-slate-400">Loading benchmark clip…</span>
              ) : pbClipUrl ? (
                <video
                  src={pbClipUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-amber-700 dark:text-[#fbbf24]">
              Today&apos;s Session ({roundedToday}%)
            </p>
            <div className="aspect-video overflow-hidden rounded-xl border border-amber-500/30 bg-[#070b14] flex items-center justify-center">
              {todayVideoUrl ? (
                <video
                  src={todayVideoUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="p-5 text-center space-y-1.5">
                  <p className="font-mono-tabular text-2xl font-semibold text-white">
                    {roundedToday}%
                  </p>
                  <p className="text-xs text-slate-400">
                    {todayDominantFeedback ??
                      'Review your reference angles above to dial form back toward your PB.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
