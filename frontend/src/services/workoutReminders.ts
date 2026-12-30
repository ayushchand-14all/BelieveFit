import { getSupabaseClient } from '../lib/storage/supabaseClient';
import {
  DEFAULT_REMINDER_SCHEDULE,
  generateWorkoutCalendarIcs,
  type ReminderSchedule,
} from '../lib/analytics/icsGenerator';
import { getSupabaseAuthUser } from './workoutHistory';

export { DEFAULT_REMINDER_SCHEDULE, generateWorkoutCalendarIcs };
export type { ReminderSchedule };

const REMINDER_STORAGE_KEY = 'believefit_reminder_settings_v1';

function normalizeTime(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_REMINDER_SCHEDULE.workout_time;
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return DEFAULT_REMINDER_SCHEDULE.workout_time;
  const hh = String(Math.min(23, Math.max(0, Number(match[1])))).padStart(2, '0');
  const mm = String(Math.min(59, Math.max(0, Number(match[2])))).padStart(2, '0');
  return `${hh}:${mm}`;
}

function normalizeDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_REMINDER_SCHEDULE.workout_days];
  const valid = Array.from(
    new Set(raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))
  ).sort((a, b) => a - b);
  return valid.length > 0 ? valid : [...DEFAULT_REMINDER_SCHEDULE.workout_days];
}

function readLocalSchedule(): ReminderSchedule {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...DEFAULT_REMINDER_SCHEDULE, workout_days: [...DEFAULT_REMINDER_SCHEDULE.workout_days] };
  }
  try {
    const raw = window.localStorage.getItem(REMINDER_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_REMINDER_SCHEDULE,
        workout_days: [...DEFAULT_REMINDER_SCHEDULE.workout_days],
      };
    }
    const parsed = JSON.parse(raw) as Partial<ReminderSchedule>;
    return {
      workout_time: normalizeTime(parsed.workout_time),
      workout_days: normalizeDays(parsed.workout_days),
      timezone:
        typeof parsed.timezone === 'string' && parsed.timezone.trim()
          ? parsed.timezone.trim()
          : DEFAULT_REMINDER_SCHEDULE.timezone,
      reminders_enabled: Boolean(parsed.reminders_enabled),
      push_subscription:
        parsed.push_subscription && typeof parsed.push_subscription === 'object'
          ? parsed.push_subscription
          : null,
    };
  } catch {
    return {
      ...DEFAULT_REMINDER_SCHEDULE,
      workout_days: [...DEFAULT_REMINDER_SCHEDULE.workout_days],
    };
  }
}

function writeLocalSchedule(schedule: ReminderSchedule): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(schedule));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadReminderSettings(): Promise<ReminderSchedule> {
  const client = getSupabaseClient();
  const user = await getSupabaseAuthUser();

  if (client && user) {
    try {
      const { data, error } = await client
        .from('profiles')
        .select('workout_time, workout_days, timezone, reminders_enabled, push_subscription')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data) {
        const mapped: ReminderSchedule = {
          workout_time: normalizeTime(data.workout_time),
          workout_days: normalizeDays(data.workout_days),
          timezone:
            typeof data.timezone === 'string' && data.timezone.trim()
              ? data.timezone.trim()
              : DEFAULT_REMINDER_SCHEDULE.timezone,
          reminders_enabled: Boolean(data.reminders_enabled),
          push_subscription:
            data.push_subscription && typeof data.push_subscription === 'object'
              ? (data.push_subscription as PushSubscriptionJSON)
              : null,
        };
        writeLocalSchedule(mapped);
        return mapped;
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  return readLocalSchedule();
}

export async function saveReminderSettings(
  schedule: ReminderSchedule
): Promise<{ savedToCloud: boolean; schedule: ReminderSchedule }> {
  const clean: ReminderSchedule = {
    workout_time: normalizeTime(schedule.workout_time),
    workout_days: normalizeDays(schedule.workout_days),
    timezone: schedule.timezone.trim() || DEFAULT_REMINDER_SCHEDULE.timezone,
    reminders_enabled: Boolean(schedule.reminders_enabled),
    push_subscription: schedule.push_subscription ?? null,
  };

  writeLocalSchedule(clean);

  const client = getSupabaseClient();
  const user = await getSupabaseAuthUser();

  if (client && user) {
    try {
      const { error } = await client.from('profiles').upsert(
        {
          id: user.id,
          workout_time: `${clean.workout_time}:00`,
          workout_days: clean.workout_days,
          timezone: clean.timezone,
          reminders_enabled: clean.reminders_enabled,
          push_subscription: clean.push_subscription,
        },
        { onConflict: 'id' }
      );
      if (!error) {
        return { savedToCloud: true, schedule: clean };
      }
    } catch {
      // Keep local fallback copy
    }
  }

  return { savedToCloud: false, schedule: clean };
}

export function downloadWorkoutCalendarIcs(schedule: ReminderSchedule): void {
  const icsContent = generateWorkoutCalendarIcs(schedule);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'believefit-workout-reminders.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushSubscribeOutcome {
  status: 'subscribed' | 'unconfigured' | 'unsupported' | 'denied' | 'error';
  message: string;
  subscription: PushSubscriptionJSON | null;
}

/**
 * Requests notification permission and subscribes to browser Web Push via the
 * registered PWA service worker (`push-sw.js` imported into Workbox SW).
 */
export async function subscribeToPushNotifications(
  currentSchedule: ReminderSchedule
): Promise<PushSubscribeOutcome> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return {
      status: 'unsupported',
      message: 'Browser Web Push notifications are not supported on this device/browser.',
      subscription: null,
    };
  }

  const vapidPublicKey = (
    (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? ''
  ).trim();

  if (!vapidPublicKey) {
    return {
      status: 'unconfigured',
      message:
        'Push keys are not configured yet (set VITE_VAPID_PUBLIC_KEY to enable live browser push alerts). Use "Add to Calendar (.ics)" for immediate 30-min reminders.',
      subscription: null,
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        status: 'denied',
        message: 'Notification permission was denied. Enable notifications in browser settings to receive push reminders.',
        subscription: null,
      };
    }

    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      }));

    const json = subscription.toJSON();
    await saveReminderSettings({
      ...currentSchedule,
      reminders_enabled: true,
      push_subscription: json,
    });

    return {
      status: 'subscribed',
      message: 'Browser push reminders enabled! You will be notified 30 minutes before your scheduled workout.',
      subscription: json,
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to register browser push reminders.',
      subscription: null,
    };
  }
}
