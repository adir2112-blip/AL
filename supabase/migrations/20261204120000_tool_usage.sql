-- Usage counters for the free tools (/tools/). Only the tool, the action and a short code
-- (e.g. "signed", "extract", "zip") are stored: never file names, text or numbers the visitor typed.
-- Visitors write through log_tool_event(); only the owner reads (dashboard tab "כלים חינמיים").

create table if not exists public.tool_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tool text not null,
  action text not null,
  detail text,
  device text
);
create index if not exists tool_events_created_at on public.tool_events (created_at);

alter table public.tool_events enable row level security;
revoke all on public.tool_events from anon, authenticated;
grant select on public.tool_events to authenticated;

-- same owner rule as the leads table (copied from its policy, so it is defined in one place)
do $$
declare q text;
begin
  select p.qual into q from pg_policies p
  where p.schemaname = 'public' and p.tablename = 'leads' and p.policyname = 'owner reads leads';
  if q is null then raise exception 'owner policy on public.leads not found'; end if;
  execute 'drop policy if exists "owner reads tool events" on public.tool_events';
  execute format('create policy "owner reads tool events" on public.tool_events for select to authenticated using (%s)', q);
end $$;

create or replace function public.log_tool_event(p_tool text, p_action text, p_detail text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_tool not in ('quote-generator','merge-pdf','pdf-editor','split-pdf','image-to-pdf','work-hours-calculator','vat-calculator','whatsapp-link-generator')
     or p_action not in ('use','download','copy','promo_view','promo_click') then
    return;
  end if;
  -- flood guard: a broken page or a bot cannot fill the table
  if (select count(*) from public.tool_events where created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  insert into public.tool_events (tool, action, detail, device)
  values (p_tool, p_action,
          nullif(left(regexp_replace(lower(coalesce(p_detail, '')), '[^a-z0-9_-]', '', 'g'), 24), ''),
          case when p_device in ('android','ios','desktop') then p_device end);
end $$;
revoke all on function public.log_tool_event(text, text, text, text) from public;
grant execute on function public.log_tool_event(text, text, text, text) to anon, authenticated;

-- counts per tool / action / detail / device since p_from (RLS applies: owner only)
create or replace function public.tool_stats(p_from timestamptz)
returns table (tool text, action text, detail text, device text, n bigint)
language sql stable security invoker set search_path = '' as $$
  select e.tool, e.action, e.detail, e.device, count(*)
  from public.tool_events e
  where e.created_at >= p_from
  group by 1, 2, 3, 4
$$;
revoke all on function public.tool_stats(timestamptz) from public, anon;
grant execute on function public.tool_stats(timestamptz) to authenticated;

-- per day (Israel time), for the chart
create or replace function public.tool_daily(p_from timestamptz)
returns table (day date, uses bigint, downloads bigint)
language sql stable security invoker set search_path = '' as $$
  select (e.created_at at time zone 'Asia/Jerusalem')::date,
         count(*) filter (where e.action = 'use'),
         count(*) filter (where e.action in ('download', 'copy'))
  from public.tool_events e
  where e.created_at >= p_from
  group by 1 order by 1
$$;
revoke all on function public.tool_daily(timestamptz) from public, anon;
grant execute on function public.tool_daily(timestamptz) to authenticated;
