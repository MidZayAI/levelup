-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  path text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now(),
  primary key (user_id, path)
);
create index if not exists docs_user_synced on public.docs (user_id, synced_at);

-- Every write gets a fresh server timestamp, which devices use to pull changes.
create or replace function public.docs_touch() returns trigger language plpgsql as $$
begin new.synced_at := clock_timestamp(); return new; end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs for each row execute function public.docs_touch();

-- Each person can only see and change their own rows.
alter table public.docs enable row level security;
drop policy if exists "own rows" on public.docs;
create policy "own rows" on public.docs for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Let signed-in users reach the table through the API (the rules above still limit them to their own rows).
grant select, insert, update, delete on public.docs to authenticated;
