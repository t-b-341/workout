-- Adds day_notes: one free-text note per day, previously stored on one device only.
--
-- rollback:
--   drop table if exists public.day_notes cascade;

create table if not exists public.day_notes (
  id          text primary key,
  user_id     uuid not null default auth.uid()
              references auth.users(id) on delete cascade,
  date        date not null,
  text        text not null default '',
  updated_at  timestamptz not null default now()
);

create unique index if not exists day_notes_user_date_idx
  on public.day_notes (user_id, date);

create index if not exists day_notes_updated_at_idx
  on public.day_notes (user_id, updated_at desc);

alter table public.day_notes enable row level security;

drop policy if exists "own_select" on public.day_notes;
create policy "own_select" on public.day_notes for select using (user_id = auth.uid());

drop policy if exists "own_modify" on public.day_notes;
create policy "own_modify" on public.day_notes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists set_updated_at on public.day_notes;
create trigger set_updated_at
  before update on public.day_notes
  for each row execute function public.tg_set_updated_at();

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'day_notes'
  ) then
    alter publication supabase_realtime add table public.day_notes;
  end if;
end $$;

grant select, insert, update, delete on public.day_notes to authenticated, service_role;
