-- BelieveFit Supabase / PostgreSQL Schema Migration
-- Stores compact structured exercise telemetry only (no raw webcam video).
-- Designed to fit comfortably inside the Supabase Free Tier (500 MB DB, 1 GB storage).

create extension if not exists "pgcrypto";

create table if not exists public.exercise_sessions (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null,
  completed_at timestamptz not null default now(),
  duration_ms integer not null check (duration_ms >= 0),
  total_reps integer not null default 0,
  completed_reps integer not null default 0,
  hold_duration_ms integer not null default 0,
  average_form_score numeric(5,2),
  best_rep_score numeric(5,2),
  average_confidence numeric(4,3) not null default 0,
  low_confidence_frames integer not null default 0,
  dominant_feedback text,
  created_at timestamptz not null default now()
);

create index if not exists idx_exercise_sessions_user_date
  on public.exercise_sessions (user_id, completed_at desc);

create table if not exists public.exercise_reps (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.exercise_sessions(id) on delete cascade,
  rep_number integer not null,
  start_time_ms integer not null,
  bottom_time_ms integer not null,
  end_time_ms integer not null,
  duration_ms integer not null,
  min_metric numeric(6,2),
  max_metric numeric(6,2),
  form_score numeric(5,2) not null,
  confidence_score numeric(4,3) not null,
  feedback_codes text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.exercise_feedback (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.exercise_sessions(id) on delete cascade,
  feedback_code text not null,
  message text not null,
  severity text not null check (severity in ('info', 'attention', 'alert')),
  timestamp_ms integer not null
);

create table if not exists public.exercise_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_split text not null default 'Upper / Lower',
  preferred_days text[] not null default '{"Mon","Tue","Thu","Sat"}',
  unit_system text not null default 'metric',
  smoothing_mode text not null default 'low-pass',
  smoothing_alpha numeric(3,2) not null default 0.38,
  show_angle_labels boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Row Level Security (users can only read/write their own rows)
alter table public.exercise_sessions enable row level security;
alter table public.exercise_reps enable row level security;
alter table public.exercise_feedback enable row level security;
alter table public.exercise_preferences enable row level security;

create policy "Users manage own sessions" on public.exercise_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users read/insert own reps" on public.exercise_reps
  for all using (
    exists (
      select 1 from public.exercise_sessions s
      where s.id = exercise_reps.session_id and s.user_id = auth.uid()
    )
  );

create policy "Users read/insert own feedback" on public.exercise_feedback
  for all using (
    exists (
      select 1 from public.exercise_sessions s
      where s.id = exercise_feedback.session_id and s.user_id = auth.uid()
    )
  );

create policy "Users manage own preferences" on public.exercise_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
