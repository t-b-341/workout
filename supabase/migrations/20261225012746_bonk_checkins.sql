-- Adds bonk_checkins: desire to drink and any drinks (task 017). Several rows per day. Synced via Dexie dirty queue.
--
-- rollback:
--   drop table if exists public.bonk_checkins cascade;

create table if not exists public.bonk_checkins (
  id             text primary key,
  user_id        uuid not null default auth.uid()
                 references auth.users(id) on delete cascade,
  date           date not null,
  logged_at      timestamptz not null default now(),
  desire         smallint not null check (desire between 1 and 5),
  drank          boolean not null,
  drinks         smallint check (drinks >= 1),
  last_drink_at  timestamptz,
  helped         text[],
  context        text[],
  note           text,
  updated_at     timestamptz not null default now()
);

create index if not exists bonk_checkins_updated_at_idx
  on public.bonk_checkins (user_id, updated_at desc);

alter table public.bonk_checkins enable row level security;

drop policy if exists "own_select" on public.bonk_checkins;
create policy "own_select" on public.bonk_checkins for select using (user_id = auth.uid());

drop policy if exists "own_modify" on public.bonk_checkins;
create policy "own_modify" on public.bonk_checkins for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists set_updated_at on public.bonk_checkins;
create trigger set_updated_at
  before update on public.bonk_checkins
  for each row execute function public.tg_set_updated_at();

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'bonk_checkins'
  ) then
    alter publication supabase_realtime add table public.bonk_checkins;
  end if;
end $$;

grant select, insert, update, delete on public.bonk_checkins to authenticated, service_role;
