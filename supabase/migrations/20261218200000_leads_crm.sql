-- Leads as a CRM board (owner 18.12.2026): a "proposal sent" stage, a follow-up reminder
-- and a history of what was done with each lead. Same owner-only RLS as before.
alter table public.leads
  add column if not exists remind_at timestamptz,
  add column if not exists activity jsonb not null default '[]'::jsonb;

alter table public.leads drop constraint if exists leads_status_check;
alter table public.leads add constraint leads_status_check
  check (status in ('new', 'contacted', 'meeting', 'proposal', 'won', 'lost'));

alter table public.leads drop constraint if exists leads_activity_check;
alter table public.leads add constraint leads_activity_check
  check (jsonb_typeof(activity) = 'array' and jsonb_array_length(activity) <= 200);

create index if not exists leads_remind_at_idx on public.leads (remind_at) where remind_at is not null;
