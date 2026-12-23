-- Adds user_settings: one row per setting, so preferences follow the user across
-- devices (task 014). Synced via Dexie dirty queue.
--
-- id is '<user_id>:<setting key>'. Keys ending in '@phone' or '@pc' hold a
-- device's settings from before they synced, and clients never update them.
-- edited_at is when the user made the change; guard_edit drops an upload that is
-- older than the stored edit, so a device coming back online can't undo a newer one.
--
-- rollback:
--   drop table if exists public.user_settings cascade;
--   drop function if exists public.tg_user_settings_guard_edit();

create table if not exists public.user_settings (
  id          text primary key,
  user_id     uuid not null default auth.uid()
              references auth.users(id) on delete cascade,
  value       jsonb not null,
  edited_at   timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists user_settings_updated_at_idx
  on public.user_settings (user_id, updated_at desc);

alter table public.user_settings enable row level security;

drop policy if exists "own_select" on public.user_settings;
create policy "own_select" on public.user_settings for select using (user_id = auth.uid());

drop policy if exists "own_modify" on public.user_settings;
create policy "own_modify" on public.user_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.tg_user_settings_guard_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A device whose clock runs ahead must not block later edits.
  new.edited_at := least(new.edited_at, now());
  if tg_op = 'UPDATE' and new.edited_at < old.edited_at then
    return null;
  end if;
  return new;
end;
$$;

-- Triggers run in name order, so this comes before set_updated_at.
drop trigger if exists guard_edit on public.user_settings;
create trigger guard_edit
  before insert or update on public.user_settings
  for each row execute function public.tg_user_settings_guard_edit();

drop trigger if exists set_updated_at on public.user_settings;
create trigger set_updated_at
  before update on public.user_settings
  for each row execute function public.tg_set_updated_at();

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'user_settings'
  ) then
    alter publication supabase_realtime add table public.user_settings;
  end if;
end $$;

grant select, insert, update, delete on public.user_settings to authenticated, service_role;
