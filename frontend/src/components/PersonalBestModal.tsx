import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CloudUpload, Loader2, Shield, Trophy, X } from 'lucide-react';
import { formatBytes } from '../lib/utils/videoUpload';
import type { PBClipUploadResult } from '../services/personalBests';

export interface PersonalBestModalProps {
  isOpen: boolean;
  exerciseName: string;
  newScore: number;
  previousScore: number | null;
  isAuthenticated: boolean;
  hasClip: boolean;
  onSaveClip: (onProgress: (pct: number) => void) => Promise<PBClipUploadResult>;
  onClose: () => void;
}

/**
 * Permission-based modal shown whenever a completed session beats the user's Personal Best.
 * Score & reference angles are already auto-saved; video clip upload requires explicit consent.
 */
export const PersonalBestModal: React.FC<PersonalBestModalProps> = ({
  isOpen,
  exerciseName,
  newScore,
  previousScore,
  isAuthenticated,
  hasClip,
  onSaveClip,
  onClose,
}) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PBClipUploadResult | null>(null);

  if (!isOpen) {
    return null;
  }

  const roundedScore = Math.round(newScore);
  const roundedPrev = previousScore !== null ? Math.round(previousScore) : null;

  const handleConfirmUpload = async () => {
    setError(null);
    setUploading(true);
    setProgress(0);
    try {
      const uploaded = await onSaveClip((fraction) => {
        setProgress(Math.round(Math.max(0, Math.min(1, fraction)) * 100));
      });
      setResult(uploaded);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to compress or upload the benchmark clip.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pb-modal-title"
      data-testid="personal-best-modal"
    >
      <div className="w-full max-w-md rounded-2xl border border-emerald-500/35 bg-white dark:bg-[#0f1625] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-[#6ee787]">
              <Trophy className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-[#6ee787]">
                {exerciseName} Benchmark
              </p>
              <h2
                id="pb-modal-title"
                className="font-display text-2xl font-bold text-slate-900 dark:text-white"
              >
                New Personal Best ({roundedScore}%)!
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close personal best dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300 space-y-2">
          <p className="font-medium text-slate-900 dark:text-slate-100">
            New Personal Best ({roundedScore}%)! Would you like to save this compressed clip as
            your personal form benchmark?
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            {roundedPrev !== null
              ? `Up from ${roundedPrev}% (+${roundedScore - roundedPrev}%). `
              : ''}
            Your best score and reference joint angles have already been saved automatically.
          </p>
        </div>

        {!isAuthenticated ? (
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3.5 text-xs text-cyan-900 dark:text-cyan-100 flex items-start gap-2.5">
            <Shield className="h-4 w-4 shrink-0 mt-0.5 text-cyan-600 dark:text-[#4cc9f0]" aria-hidden="true" />
            <div className="space-y-1.5">
              <p>
                Your PB score and reference angles are saved locally on this device. Sign in to
                save compressed benchmark clips across devices.
              </p>
              <Link
                to="/auth"
                className="inline-block font-semibold text-cyan-700 dark:text-[#4cc9f0] hover:underline"
              >
                Sign in to enable cloud PB clips →
              </Link>
            </div>
          </div>
        ) : result ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Benchmark clip saved securely</p>
              <p className="mt-0.5 font-mono-tabular">
                {formatBytes(result.originalBytes)} → {formatBytes(result.compressedBytes)} (
                {result.savedPercent}% smaller · {result.width}×{result.height})
              </p>
            </div>
          </div>
        ) : uploading ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 font-mono-tabular">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-500" aria-hidden="true" />
                Compressing &amp; uploading benchmark…
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 dark:bg-[#6ee787] transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : !hasClip ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No video clip was captured for this session (e.g., pose preview or recorder
            unavailable). Your new PB score and reference angles are saved.
          </p>
        ) : null}

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors disabled:opacity-50"
          >
            {result ? 'Done' : 'Keep Metrics Only'}
          </button>

          {isAuthenticated && hasClip && !result && (
            <button
              type="button"
              onClick={handleConfirmUpload}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
            >
              <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
              Save Compressed Clip
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
