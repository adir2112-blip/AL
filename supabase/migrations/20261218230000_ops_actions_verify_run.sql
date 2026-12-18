-- "תבדוק אם בוצע" and "בצע עכשיו" on control-centre tasks in the AL dashboard (owner 18.12.2026).
-- verify: a Claude session on the owner's computer checks whether the task is really done (read-only) and closes it
--         or renames it "לא בוצע: ...". run: a Claude session does the task now, stopping before anything outward-facing.
-- 'running' marks an action the computer has picked up and is still working on.
alter table public.ops_actions drop constraint if exists ops_actions_kind_check;
alter table public.ops_actions add constraint ops_actions_kind_check check (kind in ('done', 'snooze', 'note', 'ask', 'verify', 'run'));
alter table public.ops_actions drop constraint if exists ops_actions_status_check;
alter table public.ops_actions add constraint ops_actions_status_check check (status in ('pending', 'running', 'applied', 'failed'));

create or replace function public.ops_action_result(p_key text, p_id bigint, p_status text, p_result text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.ops_key_ok(p_key) then raise exception 'not allowed'; end if;
  if p_status not in ('running', 'applied', 'failed') then raise exception 'bad status'; end if;
  update public.ops_actions set status = p_status, result = left(p_result, 500), applied_at = now() where id = p_id;
end $$;
revoke all on function public.ops_action_result(text, bigint, text, text) from public;
grant execute on function public.ops_action_result(text, bigint, text, text) to anon;
