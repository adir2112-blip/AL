-- Publishing for client businesses (al-systems.co.il/publish.html).
-- A business signs in with its own TikTok account ("Continue with TikTok"),
-- and posts its videos to that account. A client is identified by its TikTok
-- open_id; the page keeps a random session token whose sha256 is stored here.
-- Only the edge functions (service role) read or write these tables.

create table if not exists public.social_clients (
  id bigserial primary key,
  tiktok_open_id text not null unique,
  business text,
  status text not null default 'active' check (status in ('active', 'blocked')),
  upload_day date,                 -- uploads are capped per day (see client-social)
  uploads int not null default 0,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table if not exists public.social_client_sessions (
  token_hash text primary key,
  client_id bigint not null references public.social_clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index if not exists social_client_sessions_client_idx on public.social_client_sessions (client_id);

alter table public.social_clients enable row level security;
alter table public.social_client_sessions enable row level security;
revoke all on public.social_clients from anon, authenticated;
revoke all on public.social_client_sessions from anon, authenticated;

-- Which client created a post (null = the owner's own posts).
alter table public.social_posts
  add column if not exists client_id bigint references public.social_clients (id) on delete set null;
create index if not exists social_posts_client_idx on public.social_posts (client_id) where client_id is not null;
