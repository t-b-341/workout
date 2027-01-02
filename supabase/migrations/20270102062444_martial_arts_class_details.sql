-- Task 035: martial arts classes record gi or no-gi (BJJ) and what was worked on (BJJ and Wrestling).
-- worked_on is a list of { "name": text, "types": text[] }. Both are null on existing classes.
-- Apply on Supabase BEFORE deploying the app build that writes these rows.
--
-- rollback (loses the recorded details):
--   alter table if exists public.martial_arts_logs drop constraint if exists martial_arts_logs_gi_style_check;
--   alter table if exists public.martial_arts_logs drop column if exists gi_style;
--   alter table if exists public.martial_arts_logs drop column if exists worked_on;

alter table if exists public.martial_arts_logs
  add column if not exists gi_style text,
  add column if not exists worked_on jsonb;

alter table if exists public.martial_arts_logs
  drop constraint if exists martial_arts_logs_gi_style_check;

alter table if exists public.martial_arts_logs
  add constraint martial_arts_logs_gi_style_check
  check (gi_style is null or gi_style in ('gi', 'nogi'));
