-- Adds workout_queue: planned Quick/Custom workouts, not yet done. Synced via Dexie dirty queue.
--
-- rollback:
--   drop table if exists public.workout_queue cascade;

create table if not exists public.workout_queue (
  id          text primary key,
  user_id     uuid not null default auth.uid()
              references auth.users(id) on delete cascade,
  tier        text not null,
  label       text not null default '',
  movements   jsonb not null default '[]'::jsonb,
  complex_id  text,
  sort_order  integer not null default 0,
  updated_at  timestamptz not null default now()
);

create index if not exists workout_queue_updated_at_idx
  on public.workout_queue (user_id, updated_at desc);

alter table public.workout_queue enable row level security;

drop policy if exists "own_select" on public.workout_queue;
create policy "own_select" on public.workout_queue for select using (user_id = auth.uid());

drop policy if exists "own_modify" on public.workout_queue;
create policy "own_modify" on public.workout_queue for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists set_updated_at on public.workout_queue;
create trigger set_updated_at
  before update on public.workout_queue
  for each row execute function public.tg_set_updated_at();

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'workout_queue'
  ) then
    alter publication supabase_realtime add table public.workout_queue;
  end if;
end $$;

grant select, insert, update, delete on public.workout_queue to authenticated, service_role;
