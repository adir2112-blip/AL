-- Routine table, part 2 (owner 18.12.2026): (1) "worth it or not" per routine, (2) "מחכה לך" - what waits
-- for the owner and for how long. Both are snapshots replaced as a whole by the local collector
-- (C:\ClaudeHub\ops\collect.mjs, hourly) with the GROWTH_KEY secret; only the owner reads them.

create table if not exists public.ops_verdicts (
  routine    text primary key,
  verdict    text not null check (verdict in ('keep', 'boost', 'stop', 'early', 'infra', 'unmeasured')),
  runs       int  not null default 0,   -- runs due in the last 28 days
  done       int  not null default 0,   -- of them done / partial
  outcome    text,                      -- what it brought, in words with numbers
  note       text,                      -- why this verdict
  updated_at timestamptz not null default now()
);

create table if not exists public.ops_waiting (
  id         text primary key,          -- hub item id or a source key
  title      text not null,
  project    text,
  since      date,
  kind       text,                      -- hub | series | links
  updated_at timestamptz not null default now()
);

alter table public.ops_verdicts enable row level security;
alter table public.ops_waiting enable row level security;
create policy "owner reads ops verdicts" on public.ops_verdicts for select to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
create policy "owner reads ops waiting" on public.ops_waiting for select to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');

-- p_rows: jsonb array of rows; replaces the whole table
create or replace function public.set_ops_snapshot(p_key text, p_kind text, p_rows jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_key is null
     or encode(extensions.digest(p_key, 'sha256'), 'hex') <> '02289add675b0c18ba6eafca07ab855f6871c144acefb02ee68c6a894c4a9052' then
    raise exception 'not allowed';
  end if;
  if p_kind = 'verdicts' then
    delete from public.ops_verdicts where true;
    insert into public.ops_verdicts (routine, verdict, runs, done, outcome, note)
      select r->>'routine', r->>'verdict', coalesce((r->>'runs')::int, 0), coalesce((r->>'done')::int, 0),
             left(r->>'outcome', 500), left(r->>'note', 500)
      from jsonb_array_elements(p_rows) r;
  elsif p_kind = 'waiting' then
    delete from public.ops_waiting where true;
    insert into public.ops_waiting (id, title, project, since, kind)
      select left(r->>'id', 80), left(r->>'title', 300), left(r->>'project', 60), (r->>'since')::date, left(r->>'kind', 20)
      from jsonb_array_elements(p_rows) r;
  else
    raise exception 'bad kind';
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.set_ops_snapshot(text, text, jsonb) from public;
grant execute on function public.set_ops_snapshot(text, text, jsonb) to anon;
