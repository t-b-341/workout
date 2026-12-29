-- Adds martial_arts_logs: one row per class (task 028). Not cardio and not a lifting session. Synced via Dexie dirty queue.
--
-- rollback:
--   drop table if exists public.martial_arts_logs cascade;

create table if not exists public.martial_arts_logs (
  id             text primary key,
  user_id        uuid not null default auth.uid()
                 references auth.users(id) on delete cascade,
  date           date not null,
  discipline     text not null,
  duration_min   int not null check (duration_min between 1 and 999),
  notes          text,
  logged_at      timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists martial_arts_logs_updated_at_idx
  on public.martial_arts_logs (user_id, updated_at desc);

alter table public.martial_arts_logs enable row level security;

drop policy if exists "own_select" on public.martial_arts_logs;
create policy "own_select" on public.martial_arts_logs for select using (user_id = auth.uid());

drop policy if exists "own_modify" on public.martial_arts_logs;
create policy "own_modify" on public.martial_arts_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists set_updated_at on public.martial_arts_logs;
create trigger set_updated_at
  before update on public.martial_arts_logs
  for each row execute function public.tg_set_updated_at();

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'martial_arts_logs'
  ) then
    alter publication supabase_realtime add table public.martial_arts_logs;
  end if;
end $$;

grant select, insert, update, delete on public.martial_arts_logs to authenticated, service_role;
