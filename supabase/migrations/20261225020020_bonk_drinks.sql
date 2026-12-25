-- Adds bonk_drinks: one row per tapped drink, stamped with its time (task 018). Synced via Dexie dirty queue.
--
-- rollback:
--   drop table if exists public.bonk_drinks cascade;

create table if not exists public.bonk_drinks (
  id             text primary key,
  user_id        uuid not null default auth.uid()
                 references auth.users(id) on delete cascade,
  date           date not null,
  logged_at      timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists bonk_drinks_updated_at_idx
  on public.bonk_drinks (user_id, updated_at desc);

alter table public.bonk_drinks enable row level security;

drop policy if exists "own_select" on public.bonk_drinks;
create policy "own_select" on public.bonk_drinks for select using (user_id = auth.uid());

drop policy if exists "own_modify" on public.bonk_drinks;
create policy "own_modify" on public.bonk_drinks for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists set_updated_at on public.bonk_drinks;
create trigger set_updated_at
  before update on public.bonk_drinks
  for each row execute function public.tg_set_updated_at();

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'bonk_drinks'
  ) then
    alter publication supabase_realtime add table public.bonk_drinks;
  end if;
end $$;

grant select, insert, update, delete on public.bonk_drinks to authenticated, service_role;
