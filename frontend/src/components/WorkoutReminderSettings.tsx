import React, { useEffect, useState } from 'react';
import { Bell, BellRing, CalendarPlus, Check, Loader2 } from 'lucide-react';
import {
  DEFAULT_REMINDER_SCHEDULE,
  downloadWorkoutCalendarIcs,
  loadReminderSettings,
  saveReminderSettings,
  subscribeToPushNotifications,
  type ReminderSchedule,
} from '../services/workoutReminders';

const WEEKDAYS = [
  { day: 0, short: 'Sun' },
  { day: 1, short: 'Mon' },
  { day: 2, short: 'Tue' },
  { day: 3, short: 'Wed' },
  { day: 4, short: 'Thu' },
  { day: 5, short: 'Fri' },
  { day: 6, short: 'Sat' },
];

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Australia/Sydney',
];

/**
 * Allows users to configure their preferred workout time, recurring days,
 * 30-min-before calendar reminders (.ics), and browser Web Push notifications.
 */
export const WorkoutReminderSettings: React.FC = () => {
  const [schedule, setSchedule] = useState<ReminderSchedule>(DEFAULT_REMINDER_SCHEDULE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushStatus, setPushStatus] = useState<{
    kind: 'ok' | 'info' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void loadReminderSettings()
      .then((loaded) => {
        if (active) {
          setSchedule(loaded);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleDay = (day: number) => {
    setSchedule((prev) => {
      const exists = prev.workout_days.includes(day);
      const nextDays = exists
        ? prev.workout_days.filter((d) => d !== day)
        : [...prev.workout_days, day].sort((a, b) => a - b);
      return {
        ...prev,
        workout_days: nextDays.length > 0 ? nextDays : prev.workout_days,
      };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(null);
    try {
      const res = await saveReminderSettings(schedule);
      setSchedule(res.schedule);
      setSavedNotice(
        res.savedToCloud ? 'Saved to your BelieveFit profile' : 'Saved locally on this device'
      );
      window.setTimeout(() => setSavedNotice(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    setPushLoading(true);
    setPushStatus(null);
    try {
      const outcome = await subscribeToPushNotifications(schedule);
      if (outcome.subscription) {
        setSchedule((prev) => ({
          ...prev,
          reminders_enabled: true,
          push_subscription: outcome.subscription,
        }));
      }
      setPushStatus({
        kind:
          outcome.status === 'subscribed'
            ? 'ok'
            : outcome.status === 'unconfigured'
              ? 'info'
              : 'error',
        text: outcome.message,
      });
    } finally {
      setPushLoading(false);
    }
  };

  return (
    <section
      data-testid="workout-reminder-settings"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-600 dark:text-[#4cc9f0]">
            <Bell className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Workout Reminders (30 Mins Before)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sync a recurring calendar alarm or enable browser push alerts.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={schedule.reminders_enabled}
            onChange={(e) =>
              setSchedule((prev) => ({ ...prev, reminders_enabled: e.target.checked }))
            }
            className="h-4 w-4 accent-cyan-500"
          />
          Reminders On
        </label>
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">Loading schedule…</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="reminder-time"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Preferred Workout Time
              </label>
              <input
                id="reminder-time"
                type="time"
                value={schedule.workout_time}
                onChange={(e) =>
                  setSchedule((prev) => ({ ...prev, workout_time: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reminder-timezone"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Timezone
              </label>
              <select
                id="reminder-timezone"
                value={schedule.timezone}
                onChange={(e) =>
                  setSchedule((prev) => ({ ...prev, timezone: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Recurring Workout Days
            </p>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map(({ day, short }) => {
                const active = schedule.workout_days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleDay(day)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border ${
                      active
                        ? 'border-cyan-500/60 bg-cyan-500 text-slate-950 font-semibold'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-cyan-500/40'
                    }`}
                  >
                    {short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Save Schedule
            </button>

            <button
              type="button"
              onClick={() => downloadWorkoutCalendarIcs(schedule)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090d16] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors hover:border-cyan-500/60"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-cyan-600 dark:text-[#4cc9f0]" aria-hidden="true" />
              Add to Calendar (.ics)
            </button>

            <button
              type="button"
              onClick={() => void handleEnablePush()}
              disabled={pushLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090d16] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors hover:border-emerald-500/60 disabled:opacity-60"
            >
              {pushLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <BellRing className="h-3.5 w-3.5 text-emerald-600 dark:text-[#6ee787]" aria-hidden="true" />
              )}
              Enable Browser Push Reminders
            </button>

            {savedNotice && (
              <span className="text-xs font-medium text-emerald-600 dark:text-[#6ee787]">
                {savedNotice}
              </span>
            )}
          </div>

          {pushStatus && (
            <p
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                pushStatus.kind === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : pushStatus.kind === 'info'
                    ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-900 dark:text-cyan-100'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200'
              }`}
            >
              {pushStatus.text}
            </p>
          )}

          {schedule.push_subscription && !pushStatus && (
            <p className="text-[11px] text-emerald-600 dark:text-[#6ee787]">
              Browser push subscription active on this device.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
