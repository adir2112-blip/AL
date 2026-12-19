-- "🧑‍💻 נעבוד יחד" (owner 19.12.2026): opens a visible Claude window on the owner's computer with the task's context,
-- for tasks Claude could not finish alone.
alter table public.ops_actions drop constraint if exists ops_actions_kind_check;
alter table public.ops_actions add constraint ops_actions_kind_check check (kind in ('done', 'snooze', 'note', 'ask', 'verify', 'run', 'reply', 'cowork'));
