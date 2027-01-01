-- Lets the growth engine's weekly drop detector (scripts/growth/drops.mjs, owner 27.12.2026) open the same
-- "בדיקה יזומה" Claude run the dashboard's "🔎 בדוק מה לשפר" button opens. Same GROWTH_KEY as pulse.mjs.
create or replace function public.ops_action_add(p_key text, p_project text, p_text text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare new_id bigint;
begin
  if not public.ops_key_ok(p_key) then raise exception 'not allowed'; end if;
  if p_project is null or p_project !~ '^[a-z0-9-]{2,60}$' then raise exception 'bad project'; end if;
  if p_text is null or char_length(p_text) < 10 then raise exception 'bad text'; end if;
  insert into public.ops_actions (kind, project, text, status) values ('run', p_project, left(p_text, 1000), 'pending')
    returning id into new_id;
  return new_id;
end $$;
revoke all on function public.ops_action_add(text, text, text) from public;
grant execute on function public.ops_action_add(text, text, text) to anon;
