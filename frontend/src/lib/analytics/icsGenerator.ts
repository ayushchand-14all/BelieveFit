/**
 * Pure RFC 5545 calendar (.ics) generation helpers for BelieveFit workout reminders.
 * Zero browser/DOM imports so unit tests can execute directly in Node.
 */

export interface ReminderSchedule {
  workout_time: string; // HH:MM (24-hour)
  workout_days: number[]; // 0 = Sun ... 6 = Sat
  timezone: string;
  reminders_enabled: boolean;
  push_subscription: PushSubscriptionJSON | null;
}

export const DEFAULT_REMINDER_SCHEDULE: ReminderSchedule = {
  workout_time: '18:30',
  workout_days: [1, 2, 3, 4, 5],
  timezone: 'Asia/Kolkata',
  reminders_enabled: false,
  push_subscription: null,
};

const ICS_DAY_CODES: Record<number, string> = {
  0: 'SU',
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
};

function pad2(n: number): string {
  return String(Math.floor(Math.max(0, n))).padStart(2, '0');
}

function formatIcsLocalDateTime(date: Date, hour: number, minute: number): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(hour)}${pad2(minute)}00`
  );
}

function formatIcsUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

/**
 * Generates a valid RFC 5545 `.ics` calendar file with a weekly `RRULE` for the
 * selected workout days and a `VALARM` triggering 30 minutes before (`-PT30M`).
 */
export function generateWorkoutCalendarIcs(
  schedule: Pick<ReminderSchedule, 'workout_time' | 'workout_days' | 'timezone'>,
  referenceDate: Date = new Date()
): string {
  const [rawHour = '18', rawMinute = '30'] = (schedule.workout_time || '18:30').split(':');
  const hour = Math.min(23, Math.max(0, Number.parseInt(rawHour, 10) || 0));
  const minute = Math.min(59, Math.max(0, Number.parseInt(rawMinute, 10) || 0));

  const validDays = Array.from(
    new Set(
      (schedule.workout_days ?? [])
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);

  const activeDays = validDays.length > 0 ? validDays : [1, 2, 3, 4, 5];
  const byDay = activeDays.map((d) => ICS_DAY_CODES[d]).join(',');

  // Find the first upcoming matching weekday starting from referenceDate.
  const firstStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    hour,
    minute,
    0,
    0
  );
  for (let i = 0; i < 7; i += 1) {
    if (activeDays.includes(firstStart.getDay())) {
      break;
    }
    firstStart.setDate(firstStart.getDate() + 1);
  }

  const endDate = new Date(firstStart.getTime() + 45 * 60 * 1000);
  const dtStart = formatIcsLocalDateTime(firstStart, firstStart.getHours(), firstStart.getMinutes());
  const dtEnd = formatIcsLocalDateTime(endDate, endDate.getHours(), endDate.getMinutes());
  const dtStamp = formatIcsUtcStamp(referenceDate);
  const timezone = (schedule.timezone || 'Asia/Kolkata').trim();
  const uid = `believefit-workout-${dtStart}@believefit.app`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BelieveFit//Workout Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=${timezone}:${dtStart}`,
    `DTEND;TZID=${timezone}:${dtEnd}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
    'SUMMARY:BelieveFit Workout Session',
    'DESCRIPTION:Time to train with real-time AI form coaching on BelieveFit.',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT30M',
    'DESCRIPTION:Your BelieveFit workout starts in 30 minutes',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}
