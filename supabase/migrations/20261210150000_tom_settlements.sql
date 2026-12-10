-- "חלוקת רווחים - תום": same as partner_settlements (Adir / Ori), for the
-- 50/50 partnership with Tom. One row per client payment; each partner is
-- refunded what he paid from his own pocket and the rest is split in half.
-- The payment reaches Adir, so the result is "Adir transfers X to Tom".
-- Read and written ONLY by the site owner, logged in to dashboard.html.
create table if not exists public.tom_settlements (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deal_date     date not null default current_date,
  client        text not null check (char_length(client) between 1 and 160),
  amount        numeric(12,2) not null check (amount >= 0 and amount < 100000000),
  -- [{"desc": "...", "amount": 120.5}, ...]
  adir_expenses jsonb not null default '[]'::jsonb
                check (jsonb_typeof(adir_expenses) = 'array' and jsonb_array_length(adir_expenses) <= 50),
  tom_expenses  jsonb not null default '[]'::jsonb
                check (jsonb_typeof(tom_expenses) = 'array' and jsonb_array_length(tom_expenses) <= 50),
  notes         text check (notes is null or char_length(notes) <= 2000),
  paid_to_tom   boolean not null default false,
  paid_at       date
);

create index if not exists tom_settlements_date_idx
  on public.tom_settlements (deal_date desc);

create or replace function public.tom_settlements_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists tom_settlements_touch on public.tom_settlements;
create trigger tom_settlements_touch before update on public.tom_settlements
  for each row execute function public.tom_settlements_touch();

alter table public.tom_settlements enable row level security;

revoke all on public.tom_settlements from anon;
revoke all on public.tom_settlements from authenticated;
grant select, insert, update, delete on public.tom_settlements to authenticated;

drop policy if exists "owner manages tom settlements" on public.tom_settlements;
create policy "owner manages tom settlements" on public.tom_settlements
  for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
