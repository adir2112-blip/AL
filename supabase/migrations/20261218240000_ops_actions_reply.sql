-- "תשובה לקלוד" on a control-centre task in the AL dashboard (owner 18.12.2026): Adir answers a task that waits
-- for him (e.g. "answer each: close / do / keep"); a Claude session on his computer acts on the answer.
alter table public.ops_actions drop constraint if exists ops_actions_kind_check;
alter table public.ops_actions add constraint ops_actions_kind_check check (kind in ('done', 'snooze', 'note', 'ask', 'verify', 'run', 'reply'));
