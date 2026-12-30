import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PlanBadge } from '../components/PlanBadge';
import { useBelieveFit } from '../context/BelieveFitContext';
import type { UserProfile } from '../lib/storage/types';

export const ProfilePage: React.FC = () => {
  const { store, updateProfile } = useBelieveFit();
  const [form, setForm] = useState<UserProfile>({ ...store.profile });
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  return (
    <AppShell title="Profile">
      <div className="max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Athlete Profile
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {store.user?.email ?? 'Local athlete profile'} · {store.preferences.preferredSplit}
            </p>
          </div>
          <PlanBadge />
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          <div>
            <label htmlFor="p-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Full Name
            </label>
            <input
              id="p-name"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="p-age" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Age
              </label>
              <input
                id="p-age"
                type="number"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-tabular text-sm focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="p-height" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Height (cm)
              </label>
              <input
                id="p-height"
                type="number"
                value={form.heightCm}
                onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-tabular text-sm focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="p-weight" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Weight (kg)
              </label>
              <input
                id="p-weight"
                type="number"
                value={form.weightKg}
                onChange={(e) => setForm({ ...form, weightKg: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-tabular text-sm focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="p-level" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Experience
              </label>
              <select
                id="p-level"
                value={form.experienceLevel}
                onChange={(e) =>
                  setForm({ ...form, experienceLevel: e.target.value as UserProfile['experienceLevel'] })
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
              >
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </div>
            <div>
              <label htmlFor="p-goal" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Primary Goal
              </label>
              <select
                id="p-goal"
                value={form.primaryGoal}
                onChange={(e) =>
                  setForm({ ...form, primaryGoal: e.target.value as UserProfile['primaryGoal'] })
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
              >
                <option>Strength</option>
                <option>Mobility & Form</option>
                <option>Calisthenics</option>
                <option>General Fitness</option>
              </select>
            </div>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              Save Profile
            </button>
            {saved && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
                <Check className="h-4 w-4" /> Saved
              </span>
            )}
          </div>
        </form>
      </div>
    </AppShell>
  );
};
