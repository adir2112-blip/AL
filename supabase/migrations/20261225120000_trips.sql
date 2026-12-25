-- TEMPORARY (25.12.2026): family trip page /trip/?k=<token> (Prague 26-30.12).
-- Remove after the trip: drop functions get_trip, trip_task, trip_note; drop table public.trips;
-- empty + delete bucket trip-docs; delete edge fn trip-doc; delete /trip/ and the
-- dashboard tab "טיולים" (js in trip/admin.js).
-- Personal data and documents live ONLY here (the repo is public).

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  title text not null default '',
  data jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null default '2027-01-01 00:00:00+02',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_token_len check (length(token) >= 24)
);

alter table public.trips enable row level security;
revoke all on public.trips from anon;

drop policy if exists "owner manages trips" on public.trips;
create policy "owner manages trips" on public.trips
  for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');

-- Public read by exact token only, nothing after expires_at.
create or replace function public.get_trip(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('title', t.title, 'data', t.data, 'expires_at', t.expires_at)
  from public.trips t
  where p_token is not null and length(p_token) >= 24
    and t.token = p_token and t.expires_at > now()
  limit 1
$$;
revoke all on function public.get_trip(text) from public;
grant execute on function public.get_trip(text) to anon, authenticated;

-- Private documents bucket: owner uploads; the family gets short signed URLs
-- from edge fn trip-doc only with a valid token.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-docs', 'trip-docs', false, 20971520,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "owner uploads trip docs" on storage.objects;
create policy "owner uploads trip docs" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'trip-docs' and (select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
drop policy if exists "owner reads trip docs" on storage.objects;
create policy "owner reads trip docs" on storage.objects
  for select to authenticated
  using (bucket_id = 'trip-docs' and (select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
drop policy if exists "owner updates trip docs" on storage.objects;
create policy "owner updates trip docs" on storage.objects
  for update to authenticated
  using (bucket_id = 'trip-docs' and (select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
drop policy if exists "owner deletes trip docs" on storage.objects;
create policy "owner deletes trip docs" on storage.objects
  for delete to authenticated
  using (bucket_id = 'trip-docs' and (select auth.jwt() ->> 'email') = 'adir2112@gmail.com');

-- Shared tasks + notes (the family sees each other's ticks/notes), by token only.
alter table public.trips add column if not exists shared jsonb not null default '{"tasks":{},"notes":[]}'::jsonb;

create or replace function public.get_trip(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('title', t.title, 'data', t.data, 'shared', t.shared, 'expires_at', t.expires_at)
  from public.trips t
  where p_token is not null and length(p_token) >= 24
    and t.token = p_token and t.expires_at > now()
  limit 1
$$;

create or replace function public.trip_task(p_token text, p_key text, p_done boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare r jsonb;
begin
  if p_key !~ '^[a-z0-9]{1,24}$' then return null; end if;
  update public.trips t
     set shared = jsonb_set(t.shared, array['tasks', p_key],
                            jsonb_build_object('done', coalesce(p_done, false), 'at', now()), true)
   where p_token is not null and length(p_token) >= 24 and t.token = p_token and t.expires_at > now()
  returning t.shared into r;
  return r;
end $$;

create or replace function public.trip_note(p_token text, p_text text default null, p_del text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare r jsonb; txt text := left(btrim(coalesce(p_text, '')), 1000);
begin
  if p_del is not null then
    update public.trips t
       set shared = jsonb_set(t.shared, '{notes}', coalesce((
             select jsonb_agg(n) from jsonb_array_elements(t.shared->'notes') n where n->>'id' <> p_del), '[]'::jsonb))
     where length(coalesce(p_token,'')) >= 24 and t.token = p_token and t.expires_at > now()
    returning t.shared into r;
  elsif txt <> '' then
    update public.trips t
       set shared = jsonb_set(t.shared, '{notes}', (coalesce(t.shared->'notes', '[]'::jsonb)
             || jsonb_build_array(jsonb_build_object('id', encode(extensions.gen_random_bytes(6), 'hex'), 'text', txt, 'at', now()))))
     where length(coalesce(p_token,'')) >= 24 and t.token = p_token and t.expires_at > now()
       and jsonb_array_length(coalesce(t.shared->'notes', '[]'::jsonb)) < 300
    returning t.shared into r;
  end if;
  return r;
end $$;

revoke all on function public.trip_task(text, text, boolean) from public;
revoke all on function public.trip_note(text, text, text) from public;
grant execute on function public.trip_task(text, text, boolean) to anon, authenticated;
grant execute on function public.trip_note(text, text, text) to anon, authenticated;
