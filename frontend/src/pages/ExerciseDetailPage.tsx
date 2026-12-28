import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, Info } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { ExerciseBlueprintSvg } from '../components/exercise/ExerciseBlueprintSvg';
import { EXERCISE_REGISTRY } from '../lib/exercise-analysis/exercises/registry';
import type { SupportedExerciseId } from '../lib/exercise-analysis/exercises/types';

export const ExerciseDetailPage: React.FC = () => {
  const { exerciseId } = useParams<{ exerciseId: string }>();
  const navigate = useNavigate();
  const def = EXERCISE_REGISTRY[(exerciseId as SupportedExerciseId) ?? 'squat'];

  if (!def) {
    return (
      <AppShell title="Exercise Not Found">
        <div className="rounded-2xl border border-slate-800 bg-[#0f1625] p-8 text-center">
          <p className="text-sm text-slate-300">We could not find that exercise.</p>
          <Link to="/workouts" className="mt-4 inline-block text-sm font-medium text-cyan-400">
            Back to workouts
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={def.name}>
      <div className="space-y-6">
        <Link
          to="/workouts"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to workouts
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#0a0f1c] min-h-[260px]">
            {def.imageUrl ? (
              <img
                src={def.imageUrl}
                alt={def.imageAlt}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <ExerciseBlueprintSvg exerciseId={def.id} />
            )}
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {def.category}
                <span className="mx-1.5" aria-hidden="true">·</span>
                {def.difficulty}
                <span className="mx-1.5" aria-hidden="true">·</span>
                {def.recommendedSets} × {def.recommendedTarget}
              </p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
                {def.name}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {def.cameraGuidance}
              </p>

              <div className="mt-5 rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Recommended camera angle
                </p>
                <p className="mt-1 text-sm text-cyan-700 dark:text-cyan-300">
                  {def.cameraAngleLabel}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Confidence threshold: {Math.round(def.confidenceThreshold * 100)}% required before
                  scoring
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate(`/workouts/${def.id}/analyze`)}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Start Analysis
              </button>
              <button
                type="button"
                onClick={() => navigate(`/progress?exercise=${def.id}`)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-cyan-500/40 whitespace-nowrap"
              >
                View Progress
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6">
            <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Setup & Execution Steps
            </h3>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {def.instructions.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="font-mono-tabular text-xs font-semibold text-cyan-600 dark:text-cyan-400 pt-1">
                    0{i + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            {def.limitations.length > 0 && (
              <div className="mt-6 rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 space-y-1.5">
                <p className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Known camera analysis limitations
                </p>
                {def.limitations.map((lim, i) => (
                  <p key={i} className="text-xs text-slate-700 dark:text-slate-300">
                    {lim}
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6">
            <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Form Score Weights
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Transparent component weighting normalized to 0–100.
            </p>
            <div className="mt-5 space-y-4">
              {def.scoringWeights.map((w) => (
                <div key={w.key}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{w.label}</span>
                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                      {w.weight}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-cyan-500"
                      style={{ width: `${w.weight}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
};
