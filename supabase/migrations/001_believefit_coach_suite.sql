-- BelieveFit Phase 2 + Phase 3 Coach Suite Schema Migration
-- File: supabase/migrations/001_believefit_coach_suite.sql
-- Safe to re-run (idempotent) in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. public.profiles (subscription tier, reminder schedule, Web Push token)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  subscription_tier text not null default 'free' check (subscription_tier in ('free', 'pro')),
  workout_time time,
  workout_days integer[] not null default '{1,2,3,4,5}',
  timezone text not null default 'Asia/Kolkata',
  reminders_enabled boolean not null default false,
  push_subscription jsonb,
  updated_at timestamptz not null default now()
);

-- Ensure updated_at stays current on profile updates
create or replace function public.handle_profiles_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_profiles_updated_at();

-- Automatically provision a default profile row whenever a new auth user signs up
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- 2. public.workouts (structured workout telemetry & mistake breakdown)
-- ---------------------------------------------------------------------------
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_type text not null,
  accuracy_score numeric not null,
  reps integer not null default 0,
  duration_seconds integer not null default 0,
  avg_joint_angles jsonb not null default '{}'::jsonb,
  error_breakdown jsonb not null default '[]'::jsonb,
  source text not null default 'live' check (source in ('live', 'upload')),
  created_at timestamptz not null default now()
);

create index if not exists idx_workouts_user_exercise_created
  on public.workouts (user_id, exercise_type, created_at desc);

-- ---------------------------------------------------------------------------
-- 3. public.personal_bests (one benchmark score + optional clip per exercise)
-- ---------------------------------------------------------------------------
create table if not exists public.personal_bests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_type text not null,
  best_score numeric not null,
  reference_angles jsonb not null default '{}'::jsonb,
  clip_storage_path text,
  achieved_at timestamptz not null default now(),
  unique (user_id, exercise_type)
);

-- ---------------------------------------------------------------------------
-- 4. Private Supabase Storage bucket for compressed Personal Best clips
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pb-clips', 'pb-clips', false, 20971520, array['video/mp4', 'video/webm'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Row Level Security (RLS) — tables
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workouts enable row level security;
alter table public.personal_bests enable row level security;

-- profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- workouts policies
drop policy if exists "workouts_select_own" on public.workouts;
create policy "workouts_select_own" on public.workouts
  for select using (auth.uid() = user_id);

drop policy if exists "workouts_insert_own" on public.workouts;
create policy "workouts_insert_own" on public.workouts
  for insert with check (auth.uid() = user_id);

drop policy if exists "workouts_update_own" on public.workouts;
create policy "workouts_update_own" on public.workouts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "workouts_delete_own" on public.workouts;
create policy "workouts_delete_own" on public.workouts
  for delete using (auth.uid() = user_id);

-- personal_bests policies
drop policy if exists "personal_bests_select_own" on public.personal_bests;
create policy "personal_bests_select_own" on public.personal_bests
  for select using (auth.uid() = user_id);

drop policy if exists "personal_bests_insert_own" on public.personal_bests;
create policy "personal_bests_insert_own" on public.personal_bests
  for insert with check (auth.uid() = user_id);

drop policy if exists "personal_bests_update_own" on public.personal_bests;
create policy "personal_bests_update_own" on public.personal_bests
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "personal_bests_delete_own" on public.personal_bests;
create policy "personal_bests_delete_own" on public.personal_bests
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 6. Row Level Security (RLS) — storage.objects for pb-clips bucket
--    Files must live under {auth.uid()}/...
-- ---------------------------------------------------------------------------
drop policy if exists "pb_clips_select_own" on storage.objects;
create policy "pb_clips_select_own" on storage.objects
  for select using (
    bucket_id = 'pb-clips'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "pb_clips_insert_own" on storage.objects;
create policy "pb_clips_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'pb-clips'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "pb_clips_update_own" on storage.objects;
create policy "pb_clips_update_own" on storage.objects
  for update using (
    bucket_id = 'pb-clips'
    and auth.uid()::text = (storage.foldername(name))[1]
  ) with check (
    bucket_id = 'pb-clips'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "pb_clips_delete_own" on storage.objects;
create policy "pb_clips_delete_own" on storage.objects
  for delete using (
    bucket_id = 'pb-clips'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
