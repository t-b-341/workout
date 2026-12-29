-- Task 025: check-ins (stress_logs) record mental quickness, 1-5, and no longer always have a stress rating.
-- Existing ratings are kept. A null rating still passes stress_logs_rating_check.
-- Apply on Supabase BEFORE deploying the app build that writes these rows.
--
-- rollback (the not null fails while rows without a rating exist; the delete would lose those check-ins):
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_mental_quickness_check;
--   alter table if exists public.stress_logs drop column if exists mental_quickness;
--   delete from public.stress_logs where rating is null;
--   alter table if exists public.stress_logs alter column rating set not null;

alter table if exists public.stress_logs
  add column if not exists mental_quickness smallint;

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_mental_quickness_check;

alter table if exists public.stress_logs
  add constraint stress_logs_mental_quickness_check
  check (
    mental_quickness is null
    or mental_quickness between 1 and 5
  );

alter table if exists public.stress_logs
  alter column rating drop not null;
