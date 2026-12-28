import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBelieveFit } from '../context/BelieveFitContext';
import { BrandLogo } from '../components/common/BrandLogo';
import type { FitnessPreferences } from '../lib/storage/types';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const EQUIPMENT = ['Barbell', 'Dumbbells', 'Parallettes', 'Pull-Up Bar', 'Bench', 'Bodyweight'];

export const OnboardingPreferencesPage: React.FC = () => {
  const { store, completeOnboardingPreferences } = useBelieveFit();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState<FitnessPreferences>({ ...store.preferences });

  const toggleItem = (list: string[], item: string) =>
    list.includes(item) ? list.filter((i) => i !== item) : [...list, item];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    completeOnboardingPreferences(prefs);
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 bg-bf-grid flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0f1625] p-7 sm:p-8">
        <div className="mb-5">
          <BrandLogo size="sm" className="text-white" />
        </div>
        <p className="text-xs font-medium text-cyan-400">Step 2 of 2 · Fitness Preferences</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-white">Training Schedule</h1>
        <p className="mt-1 text-sm text-slate-400">
          Customize your split, equipment, and pose analysis defaults.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="pref-split" className="block text-xs font-medium text-slate-300 mb-1.5">
              Preferred Training Split
            </label>
            <select
              id="pref-split"
              value={prefs.preferredSplit}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  preferredSplit: e.target.value as FitnessPreferences['preferredSplit'],
                })
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option>Full Body</option>
              <option>Upper / Lower</option>
              <option>Push / Pull / Legs</option>
              <option>Calisthenics Skill</option>
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">Training Days</span>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((day) => {
                const active = prefs.preferredDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setPrefs({ ...prefs, preferredDays: toggleItem(prefs.preferredDays, day) })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">Equipment Access</span>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT.map((eq) => {
                const active = prefs.equipmentAccess.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() =>
                      setPrefs({
                        ...prefs,
                        equipmentAccess: toggleItem(prefs.equipmentAccess, eq),
                      })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border ${
                      active
                        ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-cyan-400 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
          >
            Enter Dashboard
          </button>
        </form>
      </div>
    </div>
  );
};
