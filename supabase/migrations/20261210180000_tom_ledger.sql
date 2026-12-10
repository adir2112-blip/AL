-- "שותפות - תום": running ledger of the Adir / Tom 50/50 partnership
-- (replaces tom_settlements, which was per-client like Ori and never used).
-- kind / party:
--   expense    : party = who paid        (adir | tom | till)
--   income     : party = where it went   (till | adir | tom)
--   withdrawal : party = who took it from the shared till (adir | tom)
--   settlement : party = who transferred to the other     (adir | tom)
-- Balances are computed in the page (js/partners-tom.js).
-- Read and written ONLY by the site owner, logged in to dashboard.html.
do $$ begin
  if to_regclass('public.tom_settlements') is not null
     and exists (select 1 from public.tom_settlements) then
    raise exception 'tom_settlements has rows, not dropping';
  end if;
end $$;
drop table if exists public.tom_settlements;
drop function if exists public.tom_settlements_touch();

create table if not exists public.tom_ledger (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  entry_date  date not null default current_date,
  kind        text not null check (kind in ('expense','income','withdrawal','settlement')),
  party       text not null check (party in ('adir','tom','till')),
  amount      numeric(12,2) not null check (amount > 0 and amount < 100000000),
  description text check (description is null or char_length(description) <= 200),
  category    text check (category is null or char_length(category) <= 40),
  notes       text check (notes is null or char_length(notes) <= 2000),
  check (kind in ('expense','income') or party <> 'till')
);

create index if not exists tom_ledger_date_idx on public.tom_ledger (entry_date desc);

create or replace function public.tom_ledger_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists tom_ledger_touch on public.tom_ledger;
create trigger tom_ledger_touch before update on public.tom_ledger
  for each row execute function public.tom_ledger_touch();

alter table public.tom_ledger enable row level security;

revoke all on public.tom_ledger from anon;
revoke all on public.tom_ledger from authenticated;
grant select, insert, update, delete on public.tom_ledger to authenticated;

drop policy if exists "owner manages tom ledger" on public.tom_ledger;
create policy "owner manages tom ledger" on public.tom_ledger
  for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'adir2112@gmail.com');
