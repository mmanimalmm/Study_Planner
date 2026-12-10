-- RoutineOn MVP: independent from public.study_progress.
-- Run in the EXISTING Supabase project's SQL Editor while signed in as an owner.
-- This script deliberately does NOT modify any Study Planner table.
begin;
create table if not exists public.routine_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, day),
  constraint routine_entries_data_is_object check (jsonb_typeof(data) = 'object')
);
alter table public.routine_entries enable row level security;
revoke all on public.routine_entries from public, anon;
grant select, insert, update, delete on public.routine_entries to authenticated;
drop policy if exists "routine_entries_owner" on public.routine_entries;
create policy "routine_entries_owner" on public.routine_entries
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create or replace function public.routine_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  NEW.updated_at = pg_catalog.clock_timestamp();
  return NEW;
end;
$$;
drop trigger if exists routine_entries_updated_at on public.routine_entries;
create trigger routine_entries_updated_at
before update on public.routine_entries
for each row execute function public.routine_set_updated_at();
commit;

-- Optional verification (no private data printed):
-- select relname, relrowsecurity
-- from pg_class where oid='public.routine_entries'::regclass;
-- select policyname, roles, cmd from pg_policies
-- where schemaname='public' and tablename='routine_entries';