import React, { useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { useBelieveFit } from '../context/BelieveFitContext';
import type { DietMealEntry } from '../lib/storage/types';

const MEAL_IMAGE = '/src/assets/images/nutrition_meal_prep_1798440459279.jpg';

export const DietPage: React.FC = () => {
  const { store, addMeal, removeMeal, setWaterGlasses } = useBelieveFit();
  const [name, setName] = useState('');
  const [mealType, setMealType] = useState<DietMealEntry['mealType']>('Dinner');
  const [calories, setCalories] = useState('520');
  const [proteinG, setProteinG] = useState('38');
  const [carbsG, setCarbsG] = useState('48');
  const [fatG, setFatG] = useState('16');

  const totals = store.meals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: acc.proteinG + m.proteinG,
      carbsG: acc.carbsG + m.carbsG,
      fatG: acc.fatG + m.fatG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }
  );

  const handleAddMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addMeal({
      date: new Date().toISOString().slice(0, 10),
      mealType,
      name: name.trim(),
      calories: Math.max(0, Number(calories) || 0),
      proteinG: Math.max(0, Number(proteinG) || 0),
      carbsG: Math.max(0, Number(carbsG) || 0),
      fatG: Math.max(0, Number(fatG) || 0),
    });
    setName('');
  };

  return (
    <AppShell title="Diet & Nutrition">
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 min-h-[240px]">
            <img
              src={MEAL_IMAGE}
              alt="Balanced salmon, quinoa, avocado, and sweet potato recovery bowl"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090d16]/85 via-[#090d16]/30 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <p className="text-xs text-cyan-300">Daily Energy Intake</p>
              <p className="mt-1 font-mono-tabular text-4xl font-semibold">
                {totals.calories} <span className="text-base font-normal text-slate-300">kcal</span>
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Macro Breakdown
              </h2>
              <div className="mt-4 grid grid-cols-3 gap-4">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Protein</p>
                  <p className="mt-1 font-mono-tabular text-2xl font-semibold text-cyan-600 dark:text-cyan-400">
                    {totals.proteinG}g
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Carbs</p>
                  <p className="mt-1 font-mono-tabular text-2xl font-semibold text-violet-600 dark:text-violet-400">
                    {totals.carbsG}g
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Fat</p>
                  <p className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                    {totals.fatG}g
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Hydration</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {store.waterGlasses} of 8 glasses logged today
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease water glasses"
                  onClick={() => setWaterGlasses(store.waterGlasses - 1)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 hover:border-cyan-500/40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-mono-tabular text-lg font-semibold w-8 text-center">
                  {store.waterGlasses}
                </span>
                <button
                  type="button"
                  aria-label="Increase water glasses"
                  onClick={() => setWaterGlasses(store.waterGlasses + 1)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 hover:border-cyan-500/40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddMeal}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Log Meal
            </h2>

            <div>
              <label htmlFor="meal-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Meal Description
              </label>
              <input
                id="meal-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Chicken rice bowl"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="meal-type" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Type
                </label>
                <select
                  id="meal-type"
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as DietMealEntry['mealType'])}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
                >
                  <option>Breakfast</option>
                  <option>Lunch</option>
                  <option>Dinner</option>
                  <option>Snack</option>
                </select>
              </div>
              <div>
                <label htmlFor="meal-cal" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Calories
                </label>
                <input
                  id="meal-cal"
                  type="number"
                  min={0}
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 font-mono-tabular text-sm focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="meal-p" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Protein (g)
                </label>
                <input
                  id="meal-p"
                  type="number"
                  min={0}
                  value={proteinG}
                  onChange={(e) => setProteinG(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 font-mono-tabular text-sm focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="meal-c" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Carbs (g)
                </label>
                <input
                  id="meal-c"
                  type="number"
                  min={0}
                  value={carbsG}
                  onChange={(e) => setCarbsG(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 font-mono-tabular text-sm focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="meal-f" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Fat (g)
                </label>
                <input
                  id="meal-f"
                  type="number"
                  min={0}
                  value={fatG}
                  onChange={(e) => setFatG(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 font-mono-tabular text-sm focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-cyan-500 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              Add Meal Entry
            </button>
          </form>

          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Logged Meals
            </h2>
            <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800/80">
              {store.meals.map((m) => (
                <div key={m.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {m.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {m.mealType} · {m.proteinG}g P · {m.carbsG}g C · {m.fatG}g F
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                      {m.calories} kcal
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${m.name}`}
                      onClick={() => removeMeal(m.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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
