-- Growth engine (scripts/growth/): daily numbers from this database for the scoreboard.
-- Called by the daily GitHub Action with the GROWTH_KEY secret. Only the key's sha256 is stored here.
-- Returns daily COUNTS only (leads, tool usage, social views) — never names, phones or messages.

create or replace function public.growth_db_metrics(p_key text, p_from date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if p_key is null
     or encode(extensions.digest(p_key, 'sha256'), 'hex') <> '02289add675b0c18ba6eafca07ab855f6871c144acefb02ee68c6a894c4a9052' then
    raise exception 'not allowed';
  end if;
  select jsonb_build_object(
    'leads', coalesce((
      select jsonb_object_agg(d, n) from (
        select (created_at at time zone 'Asia/Jerusalem')::date::text d, count(*) n
        from public.leads where created_at >= p_from group by 1) x), '{}'::jsonb),
    'leads_by_source', coalesce((
      select jsonb_object_agg(s, n) from (
        select coalesce(source, '?') s, count(*) n from public.leads where created_at >= p_from group by 1) x), '{}'::jsonb),
    'tools', coalesce((
      select jsonb_object_agg(d, a) from (
        select d, jsonb_object_agg(action, n) a from (
          select (created_at at time zone 'Asia/Jerusalem')::date::text d, action, count(*) n
          from public.tool_events where created_at >= p_from group by 1, 2) y group by d) x), '{}'::jsonb),
    -- total views so far per brand (the snapshot stores the daily difference)
    'social_views_total', coalesce((
      select jsonb_object_agg(brand, v) from (
        select p.brand, sum(coalesce(t.views, 0)) v
        from public.social_targets t join public.social_posts p on p.id = t.post_id
        group by p.brand) x), '{}'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.growth_db_metrics(text, date) from public;
grant execute on function public.growth_db_metrics(text, date) to anon;
