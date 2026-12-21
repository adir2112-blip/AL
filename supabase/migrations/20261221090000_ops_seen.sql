-- "מחכה לך" (owner 21.12.2026): what the owner already saw or hid is kept on the server, so closing a row
-- on the computer also closes it on the phone and in any other browser (it was per-browser before).
create table if not exists public.ops_seen (
  id text primary key,            -- 'res-<action id>' for a result from Claude, otherwise the inbox row id
  until timestamptz,              -- null = for good; a time = hidden until then
  created_at timestamptz not null default now()
);
alter table public.ops_seen enable row level security;
create policy "owner manages ops seen" on public.ops_seen for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
revoke all on public.ops_seen from anon;
grant select, insert, update, delete on public.ops_seen to authenticated;
