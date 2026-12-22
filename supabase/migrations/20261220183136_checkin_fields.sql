-- Task 006: stress_logs becomes the general check-in (mood, energy, focus, irritability, school load, sleep, tags),
-- and readiness_logs gets an optional pain site. All new columns are nullable; old rows stay valid.
-- Apply on Supabase BEFORE deploying the app build that writes these fields.
--
-- rollback:
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_mood_check;
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_energy_check;
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_focus_check;
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_irritability_check;
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_school_load_check;
--   alter table if exists public.stress_logs drop column if exists mood;
--   alter table if exists public.stress_logs drop column if exists energy;
--   alter table if exists public.stress_logs drop column if exists focus;
--   alter table if exists public.stress_logs drop column if exists irritability;
--   alter table if exists public.stress_logs drop column if exists school_load;
--   alter table if exists public.stress_logs drop column if exists sleep_hours;
--   alter table if exists public.stress_logs drop column if exists tags;
--   alter table if exists public.readiness_logs drop column if exists pain_site;

alter table if exists public.stress_logs
  add column if not exists mood smallint,
  add column if not exists energy smallint,
  add column if not exists focus smallint,
  add column if not exists irritability smallint,
  add column if not exists school_load smallint,
  add column if not exists sleep_hours real,
  add column if not exists tags text[];

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_mood_check;

alter table if exists public.stress_logs
  add constraint stress_logs_mood_check
  check (
    mood is null
    or mood between 1 and 5
  );

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_energy_check;

alter table if exists public.stress_logs
  add constraint stress_logs_energy_check
  check (
    energy is null
    or energy between 1 and 5
  );

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_focus_check;

alter table if exists public.stress_logs
  add constraint stress_logs_focus_check
  check (
    focus is null
    or focus between 1 and 5
  );

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_irritability_check;

alter table if exists public.stress_logs
  add constraint stress_logs_irritability_check
  check (
    irritability is null
    or irritability between 1 and 5
  );

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_school_load_check;

alter table if exists public.stress_logs
  add constraint stress_logs_school_load_check
  check (
    school_load is null
    or school_load between 0 and 3
  );

alter table if exists public.readiness_logs
  add column if not exists pain_site text;
