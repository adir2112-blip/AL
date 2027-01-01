-- Leads board also tracks partners and people in follow-up (owner 1.1.2027):
-- a "next step" line per lead, manual adding from the dashboard (partner / manual sources),
-- phone optional for partners known only by email. Same owner-only RLS as before.
alter table public.leads
  add column if not exists next_step text check (next_step is null or char_length(next_step) <= 300);

alter table public.leads alter column phone drop not null;

alter table public.leads drop constraint if exists leads_source_check;
alter table public.leads add constraint leads_source_check
  check (source in ('contact', 'demo', 'partner', 'manual'));

grant insert on public.leads to authenticated;
drop policy if exists "owner inserts leads" on public.leads;
create policy "owner inserts leads" on public.leads for insert to authenticated
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
