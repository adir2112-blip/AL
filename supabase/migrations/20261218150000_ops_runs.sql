-- Daily routine log (owner 18.12.2026: "תרכז לי את כל הדברים שאתה אמור לבצע בשגרה עם טבלה יומית
-- של מה בוצע מה לא, ואם בוצע מה התועלת"). One row per routine per day.
-- Writers: the nightly collector (C:\ClaudeHub\ops\collect.mjs, GitHub/Windows runs) and every scheduled
-- Claude session (C:\ClaudeHub\ops\log.mjs) through log_ops_run() with the GROWTH_KEY secret
-- (only its sha256 is stored here). Reader: the owner in the AL dashboard (tab "שגרה"), and the morning
-- growth report through ops_runs_since().
-- The list of routines and their days lives in the repo: data/ops/routines.json.

create table if not exists public.ops_runs (
  routine    text not null,
  run_date   date not null,
  status     text not null check (status in ('done', 'partial', 'failed', 'skipped')),
  summary    text,
  benefit    text,
  link       text,
  source     text not null default 'session',  -- session | collector
  updated_at timestamptz not null default now(),
  primary key (routine, run_date)
);

alter table public.ops_runs enable row level security;

create policy "owner reads ops runs" on public.ops_runs
  for select to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');

-- Insert or update one day of one routine. A collector row never overwrites what a session wrote
-- itself (the session knows what it did and what it was worth).
create or replace function public.log_ops_run(
  p_key text, p_routine text, p_date date, p_status text,
  p_summary text default null, p_benefit text default null, p_link text default null,
  p_source text default 'session')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null
     or encode(extensions.digest(p_key, 'sha256'), 'hex') <> '02289add675b0c18ba6eafca07ab855f6871c144acefb02ee68c6a894c4a9052' then
    raise exception 'not allowed';
  end if;
  if p_routine !~ '^[a-z0-9-]{2,40}$' then raise exception 'bad routine'; end if;
  insert into public.ops_runs (routine, run_date, status, summary, benefit, link, source)
  values (p_routine, p_date, p_status, left(p_summary, 1000), left(p_benefit, 500), left(p_link, 300),
          case when p_source = 'collector' then 'collector' else 'session' end)
  on conflict (routine, run_date) do update
    set status = excluded.status, summary = excluded.summary, benefit = coalesce(excluded.benefit, public.ops_runs.benefit),
        link = coalesce(excluded.link, public.ops_runs.link), source = excluded.source, updated_at = now()
    where public.ops_runs.source = 'collector' or excluded.source = 'session';
end $$;

create or replace function public.ops_runs_since(p_key text, p_from date)
returns setof public.ops_runs language plpgsql stable security definer set search_path = '' as $$
begin
  if p_key is null
     or encode(extensions.digest(p_key, 'sha256'), 'hex') <> '02289add675b0c18ba6eafca07ab855f6871c144acefb02ee68c6a894c4a9052' then
    raise exception 'not allowed';
  end if;
  return query select * from public.ops_runs where run_date >= p_from order by run_date, routine;
end $$;

revoke all on function public.log_ops_run(text, text, date, text, text, text, text, text) from public;
revoke all on function public.ops_runs_since(text, date) from public;
grant execute on function public.log_ops_run(text, text, date, text, text, text, text, text) to anon;
grant execute on function public.ops_runs_since(text, date) to anon;
