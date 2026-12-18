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

-- ---------- Reminders (phone notifications) ----------
-- One row per device that turned reminders on. Each person only sees their own devices.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  tz text not null default 'America/New_York',
  last jsonb not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "own devices" on public.push_subs;
create policy "own devices" on public.push_subs for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.push_subs to authenticated;

-- Notification keys, created by the remind function on first run. No access rules: only the server can read it.
create table if not exists public.push_keys (id int primary key, public text not null, private text not null);
alter table public.push_keys enable row level security;
-- The reminder function runs as service_role; it needs these.
grant select, insert, update, delete on public.push_keys, public.push_subs to service_role;
grant select on public.docs to service_role;

-- ---------- Progress photos (encrypted on the device before upload) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('photos', 'photos', false, 5242880)
on conflict (id) do update set public = false, file_size_limit = 5242880;
drop policy if exists "photos: own folder read" on storage.objects;
drop policy if exists "photos: own folder write" on storage.objects;
drop policy if exists "photos: own folder update" on storage.objects;
drop policy if exists "photos: own folder delete" on storage.objects;
create policy "photos: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: own folder write" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: own folder update" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
