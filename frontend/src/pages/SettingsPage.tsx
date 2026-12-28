import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { useBelieveFit } from '../context/BelieveFitContext';
import { isSupabaseConfigured } from '../lib/storage/supabaseClient';
import type { SmoothingMode } from '../lib/exercise-analysis/smoothing';

export const SettingsPage: React.FC = () => {
  const { store, updatePreferences, resetDemoData, signOut, openUnavailable } = useBelieveFit();
  const navigate = useNavigate();
  const prefs = store.preferences;

  return (
    <AppShell title="Settings">
      <div className="max-w-2xl space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Appearance & Units
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Theme</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between dark navy and crisp light workspace.
              </p>
            </div>
            <div className="flex rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1">
              {(['dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => updatePreferences({ theme: t })}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    prefs.theme === t
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Unit System</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Used for body measurements and training logs.
              </p>
            </div>
            <div className="flex rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1">
              {(['metric', 'imperial'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => updatePreferences({ unitSystem: u })}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    prefs.unitSystem === u
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Pose Analysis Tuning
          </h2>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <label htmlFor="smooth-mode" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Landmark Smoothing Filter
              </label>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Controls jitter damping during live camera analysis.
              </p>
            </div>
            <select
              id="smooth-mode"
              value={prefs.smoothingMode}
              onChange={(e) =>
                updatePreferences({ smoothingMode: e.target.value as SmoothingMode })
              }
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
            >
              <option value="low-pass">Adaptive Low-Pass</option>
              <option value="ema">Exponential Moving Avg</option>
              <option value="moving-average">Moving Average</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="smooth-alpha" className="font-medium text-slate-700 dark:text-slate-300">
                Responsiveness Factor
              </label>
              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                {prefs.smoothingAlpha.toFixed(2)}
              </span>
            </div>
            <input
              id="smooth-alpha"
              type="range"
              min={0.15}
              max={0.85}
              step={0.05}
              value={prefs.smoothingAlpha}
              onChange={(e) => updatePreferences({ smoothingAlpha: Number(e.target.value) })}
              className="w-full accent-cyan-500"
            />
          </div>

          <label className="flex items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 pt-4 cursor-pointer">
            <div>
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Show angle labels on skeleton
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Displays numeric joint degrees directly over the overlay.
              </span>
            </div>
            <input
              type="checkbox"
              checked={prefs.showAngleLabels}
              onChange={(e) => updatePreferences({ showAngleLabels: e.target.checked })}
              className="h-4 w-4 accent-cyan-500"
            />
          </label>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-4">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Privacy, Data & Account
          </h2>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Storage mode:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {isSupabaseConfigured ? 'Supabase PostgreSQL connected' : 'Local browser storage (prototype)'}
            </strong>
            . Raw camera video stays on your device and is never uploaded for analysis.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => openUnavailable('medicalAnalysis')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/40"
            >
              Non-Medical Disclaimer
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500/40"
            >
              Reset Seed Data
            </button>
            <button
              type="button"
              onClick={() => {
                signOut();
                navigate('/');
              }}
              className="rounded-xl border border-rose-500/40 px-4 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            >
              Sign Out
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
};
