-- Task 022: check-ins (stress_logs) also record anxiety and hunger, 1-5. Nullable; old rows stay valid.
-- Apply on Supabase BEFORE deploying the app build that writes these fields.
--
-- rollback:
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_anxiety_check;
--   alter table if exists public.stress_logs drop constraint if exists stress_logs_hunger_check;
--   alter table if exists public.stress_logs drop column if exists anxiety;
--   alter table if exists public.stress_logs drop column if exists hunger;

alter table if exists public.stress_logs
  add column if not exists anxiety smallint,
  add column if not exists hunger smallint;

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_anxiety_check;

alter table if exists public.stress_logs
  add constraint stress_logs_anxiety_check
  check (
    anxiety is null
    or anxiety between 1 and 5
  );

alter table if exists public.stress_logs
  drop constraint if exists stress_logs_hunger_check;

alter table if exists public.stress_logs
  add constraint stress_logs_hunger_check
  check (
    hunger is null
    or hunger between 1 and 5
  );
