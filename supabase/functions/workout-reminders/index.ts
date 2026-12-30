/**
 * Supabase Edge Function Skeleton: workout-reminders
 *
 * Schedules "30 minutes before workout" Web Push notifications for opted-in users.
 *
 * ---------------------------------------------------------------------------
 * Deployment & pg_cron Setup (run in Supabase SQL Editor after deploy):
 * ---------------------------------------------------------------------------
 * 1. Deploy this function:
 *      supabase functions deploy workout-reminders
 * 2. Configure Edge Function secrets:
 *      supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:coach@believefit.app
 * 3. Enable pg_cron + pg_net extensions in Supabase Dashboard -> Database -> Extensions.
 * 4. Schedule invocation every 15 minutes:
 *      select cron.schedule(
 *        'believefit-workout-reminders',
 *        '*/15 * * * *',
 *        $$
 *        select net.http_post(
 *          url := 'https://<YOUR-PROJECT-REF>.supabase.co/functions/v1/workout-reminders',
 *          headers := jsonb_build_object(
 *            'Authorization', 'Bearer <YOUR-SERVICE-ROLE-OR-CRON-SECRET>',
 *            'Content-Type', 'application/json'
 *          ),
 *          body := '{}'::jsonb
 *        );
 *        $$
 *      );
 */

// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface ProfileReminderRow {
  id: string;
  workout_time: string | null;
  workout_days: number[] | null;
  timezone: string | null;
  reminders_enabled: boolean;
  push_subscription: Record<string, any> | null;
}

function getLocalClock(now: Date, timeZone: string): { day: number; minutesOfDay: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    day: dayMap[weekdayStr] ?? now.getUTCDay(),
    minutesOfDay: hour * 60 + minute,
  };
}

function isThirtyMinutesAway(
  profile: ProfileReminderRow,
  now: Date
): boolean {
  if (!profile.workout_time || !profile.reminders_enabled) return false;
  const tz = profile.timezone || 'Asia/Kolkata';
  const days = Array.isArray(profile.workout_days) ? profile.workout_days : [1, 2, 3, 4, 5];

  const [hhStr = '18', mmStr = '30'] = profile.workout_time.split(':');
  const scheduledMinutes = Number(hhStr) * 60 + Number(mmStr);
  if (!Number.isFinite(scheduledMinutes)) return false;

  const { day, minutesOfDay } = getLocalClock(now, tz);
  if (!days.includes(day)) return false;

  // Match the 15-minute cron window around "30 minutes before" (23..37 mins out).
  const delta = scheduledMinutes - minutesOfDay;
  return delta >= 23 && delta <= 37;
}

Deno.serve(async (_req: Request) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Missing Supabase service credentials.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data, error } = await supabase
    .from('profiles')
    .select('id, workout_time, workout_days, timezone, reminders_enabled, push_subscription')
    .eq('reminders_enabled', true)
    .not('push_subscription', 'is', null);

  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const now = new Date();
  const dueProfiles = ((data ?? []) as ProfileReminderRow[]).filter((row) =>
    isThirtyMinutesAway(row, now)
  );

  // Web Push dispatch hook:
  // Integrate `npm:web-push` (or a Deno-compatible VAPID sender) using
  // VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT secrets.
  //
  // Example payload matching frontend/public/push-sw.js:
  // {
  //   title: 'BelieveFit Workout Reminder',
  //   body: 'Your BelieveFit workout starts in 30 minutes!',
  //   url: '/workouts',
  //   tag: 'believefit-workout-reminder'
  // }

  return new Response(
    JSON.stringify({
      ok: true,
      checked: (data ?? []).length,
      due: dueProfiles.length,
      notifiedUserIds: dueProfiles.map((p) => p.id),
      note: 'Skeleton ready — wire VAPID web-push sender once VAPID secrets are provisioned.',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
