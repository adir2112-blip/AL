-- "חלוקת רווחים": one row per client payment, split 50/50 between the
-- partners (Adir, Ori) after each one is refunded what he paid from his own
-- pocket. The payment always reaches Adir, so the result is "Adir transfers
-- X to Ori". Amounts are computed in the page; the rows hold the inputs.
-- Read and written ONLY by the site owner, logged in to dashboard.html.
create table if not exists public.partner_settlements (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deal_date     date not null default current_date,
  client        text not null check (char_length(client) between 1 and 160),
  amount        numeric(12,2) not null check (amount >= 0 and amount < 100000000),
  -- [{"desc": "...", "amount": 120.5}, ...]
  adir_expenses jsonb not null default '[]'::jsonb
                check (jsonb_typeof(adir_expenses) = 'array' and jsonb_array_length(adir_expenses) <= 50),
  ori_expenses  jsonb not null default '[]'::jsonb
                check (jsonb_typeof(ori_expenses) = 'array' and jsonb_array_length(ori_expenses) <= 50),
  notes         text check (notes is null or char_length(notes) <= 2000),
  paid_to_ori   boolean not null default false,
  paid_at       date
);

create index if not exists partner_settlements_date_idx
  on public.partner_settlements (deal_date desc);

create or replace function public.partner_settlements_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists partner_settlements_touch on public.partner_settlements;
create trigger partner_settlements_touch before update on public.partner_settlements
  for each row execute function public.partner_settlements_touch();

alter table public.partner_settlements enable row level security;

revoke all on public.partner_settlements from anon;
revoke all on public.partner_settlements from authenticated;
grant select, insert, update, delete on public.partner_settlements to authenticated;

drop policy if exists "owner manages partner settlements" on public.partner_settlements;
create policy "owner manages partner settlements" on public.partner_settlements
  for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
