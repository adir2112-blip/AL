-- One control screen for every project (owner 18.12.2026):
--  ops_projects  a card per project (light, open items, next check, last note), from the local control centre
--  ops_health    is each site / database up, checked every 10 minutes from the owner's computer
--  ops_actions   what the owner asks from the dashboard (done / snooze / note / instruction for Claude);
--                the computer applies it to the control centre and writes back the result
--  ops_money     income and expenses, per product and month (recurring rows repeat every month)
-- Snapshots are written by C:\ClaudeHub\ops\pulse.mjs with the GROWTH_KEY secret; only the owner reads them.

create table if not exists public.ops_projects (
  id          text primary key,
  name        text not null,
  category    text,
  status      text,                 -- active | paused | inactive (control centre)
  light       text not null check (light in ('green', 'yellow', 'red', 'gray')),
  why         text,                 -- one line: why this colour
  open_items  int not null default 0,
  adir_items  int not null default 0,
  overdue     int not null default 0,
  next_due    date,
  next_title  text,
  last_note   text,
  last_at     timestamptz,
  url         text,
  done7       int not null default 0,
  done_prev7  int not null default 0,
  items       jsonb not null default '[]'::jsonb,   -- open items: id, title, owner, type, due, created
  updated_at  timestamptz not null default now()
);

create table if not exists public.ops_health (
  id          text primary key,     -- e.g. site:callio, db:callio
  project     text,
  name        text not null,
  ok          boolean not null,
  ms          int,
  detail      text,
  checked_at  timestamptz not null default now()
);

create table if not exists public.ops_actions (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('done', 'snooze', 'note', 'ask')),
  item_id     text check (item_id is null or char_length(item_id) <= 80),
  project     text check (project is null or char_length(project) <= 60),
  text        text check (text is null or char_length(text) <= 1000),
  due         date,
  status      text not null default 'pending' check (status in ('pending', 'applied', 'failed')),
  applied_at  timestamptz,
  result      text
);

create table if not exists public.ops_money (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('income', 'expense')),
  product     text check (product is null or char_length(product) <= 60),
  label       text not null check (char_length(label) between 1 and 200),
  amount      numeric(12, 2) not null check (amount >= 0),
  month       date,                 -- first day of the month; null for a recurring row
  recurring   boolean not null default false,
  since       date,                 -- recurring: first month it counts
  until       date,                 -- recurring: last month it counts (null = still running)
  check (recurring or month is not null)
);

alter table public.ops_projects enable row level security;
alter table public.ops_health enable row level security;
alter table public.ops_actions enable row level security;
alter table public.ops_money enable row level security;

create policy "owner reads ops projects" on public.ops_projects for select to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
create policy "owner reads ops health" on public.ops_health for select to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
create policy "owner reads ops actions" on public.ops_actions for select to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
create policy "owner adds ops actions" on public.ops_actions for insert to authenticated
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com' and status = 'pending');
create policy "owner manages money" on public.ops_money for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');

revoke all on public.ops_projects, public.ops_health, public.ops_actions, public.ops_money from anon;
grant select on public.ops_projects, public.ops_health to authenticated;
grant select, insert on public.ops_actions to authenticated;
grant select, insert, update, delete on public.ops_money to authenticated;

create or replace function public.ops_key_ok(p_key text) returns boolean
language sql immutable set search_path = '' as $$
  select p_key is not null and encode(extensions.digest(p_key, 'sha256'), 'hex') = '02289add675b0c18ba6eafca07ab855f6871c144acefb02ee68c6a894c4a9052'
$$;
revoke all on function public.ops_key_ok(text) from public;

-- snapshots: projects / health (replaces the whole table)
create or replace function public.set_ops_board(p_key text, p_kind text, p_rows jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.ops_key_ok(p_key) then raise exception 'not allowed'; end if;
  if p_kind = 'projects' then
    delete from public.ops_projects where true;
    insert into public.ops_projects (id, name, category, status, light, why, open_items, adir_items, overdue, next_due, next_title, last_note, last_at, url, done7, done_prev7, items)
      select left(r->>'id', 60), left(r->>'name', 120), left(r->>'category', 60), left(r->>'status', 20), r->>'light', left(r->>'why', 300),
             coalesce((r->>'open_items')::int, 0), coalesce((r->>'adir_items')::int, 0), coalesce((r->>'overdue')::int, 0),
             (r->>'next_due')::date, left(r->>'next_title', 300), left(r->>'last_note', 500), (r->>'last_at')::timestamptz, left(r->>'url', 300),
             coalesce((r->>'done7')::int, 0), coalesce((r->>'done_prev7')::int, 0), coalesce(r->'items', '[]'::jsonb)
      from jsonb_array_elements(p_rows) r;
  elsif p_kind = 'health' then
    delete from public.ops_health where true;
    insert into public.ops_health (id, project, name, ok, ms, detail)
      select left(r->>'id', 80), left(r->>'project', 60), left(r->>'name', 120), (r->>'ok')::boolean, (r->>'ms')::int, left(r->>'detail', 300)
      from jsonb_array_elements(p_rows) r;
  else
    raise exception 'bad kind';
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.set_ops_board(text, text, jsonb) from public;
grant execute on function public.set_ops_board(text, text, jsonb) to anon;

-- the computer picks up pending actions and reports back
create or replace function public.ops_actions_pending(p_key text)
returns setof public.ops_actions language plpgsql security definer set search_path = '' as $$
begin
  if not public.ops_key_ok(p_key) then raise exception 'not allowed'; end if;
  return query select * from public.ops_actions where status = 'pending' order by id limit 50;
end $$;
revoke all on function public.ops_actions_pending(text) from public;
grant execute on function public.ops_actions_pending(text) to anon;

create or replace function public.ops_action_result(p_key text, p_id bigint, p_status text, p_result text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.ops_key_ok(p_key) then raise exception 'not allowed'; end if;
  if p_status not in ('applied', 'failed') then raise exception 'bad status'; end if;
  update public.ops_actions set status = p_status, result = left(p_result, 500), applied_at = now() where id = p_id;
end $$;
revoke all on function public.ops_action_result(text, bigint, text, text) from public;
grant execute on function public.ops_action_result(text, bigint, text, text) to anon;
