import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBelieveFit } from '../context/BelieveFitContext';
import { BrandLogo } from '../components/common/BrandLogo';
import type { UserProfile } from '../lib/storage/types';

export const OnboardingProfilePage: React.FC = () => {
  const { store, completeOnboardingProfile } = useBelieveFit();
  const navigate = useNavigate();
  const [form, setForm] = useState<UserProfile>({ ...store.profile });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    completeOnboardingProfile(form);
    navigate('/onboarding/preferences');
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 bg-bf-grid flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0f1625] p-7 sm:p-8">
        <div className="mb-5">
          <BrandLogo size="sm" className="text-white" />
        </div>
        <p className="text-xs font-medium text-cyan-400">Step 1 of 2 · Profile Setup</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-white">Athlete Details</h1>
        <p className="mt-1 text-sm text-slate-400">
          Used to personalize recommended targets and training volume.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Display Name
            </label>
            <input
              id="prof-name"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="prof-age" className="block text-xs font-medium text-slate-300 mb-1.5">
                Age
              </label>
              <input
                id="prof-age"
                type="number"
                min={14}
                max={95}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 font-mono-tabular text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-height" className="block text-xs font-medium text-slate-300 mb-1.5">
                Height (cm)
              </label>
              <input
                id="prof-height"
                type="number"
                min={120}
                max={230}
                value={form.heightCm}
                onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 font-mono-tabular text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-weight" className="block text-xs font-medium text-slate-300 mb-1.5">
                Weight (kg)
              </label>
              <input
                id="prof-weight"
                type="number"
                min={35}
                max={220}
                value={form.weightKg}
                onChange={(e) => setForm({ ...form, weightKg: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 font-mono-tabular text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-exp" className="block text-xs font-medium text-slate-300 mb-1.5">
                Experience Level
              </label>
              <select
                id="prof-exp"
                value={form.experienceLevel}
                onChange={(e) =>
                  setForm({ ...form, experienceLevel: e.target.value as UserProfile['experienceLevel'] })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </div>
            <div>
              <label htmlFor="prof-goal" className="block text-xs font-medium text-slate-300 mb-1.5">
                Primary Goal
              </label>
              <select
                id="prof-goal"
                value={form.primaryGoal}
                onChange={(e) =>
                  setForm({ ...form, primaryGoal: e.target.value as UserProfile['primaryGoal'] })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option>Strength</option>
                <option>Mobility & Form</option>
                <option>Calisthenics</option>
                <option>General Fitness</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="mt-2 w-full rounded-xl bg-cyan-400 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
          >
            Continue to Preferences
          </button>
        </form>
      </div>
    </div>
  );
};
