-- Acquisition Stars & Premium Backend Schema (Supabase Postgres)
-- Run this in Supabase SQL Editor.
-- Security: Row Level Security (RLS) is ENABLED with NO public policies.
-- Only the backend using SUPABASE_SERVICE_ROLE_KEY can read or write these tables.

create table if not exists public.pricing_config (
  id text primary key check (id = 'default'),
  star_price_usd numeric(12, 6) not null check (star_price_usd > 0 and star_price_usd < 10),
  premium_3_usd numeric(12, 2) not null check (premium_3_usd > 0 and premium_3_usd < 1000),
  premium_6_usd numeric(12, 2) not null check (premium_6_usd > 0 and premium_6_usd < 1000),
  premium_12_usd numeric(12, 2) not null check (premium_12_usd > 0 and premium_12_usd < 1000),
  gram_price_usd numeric(12, 4) not null check (gram_price_usd > 0 and gram_price_usd < 10000),
  updated_at timestamptz not null default now()
);

insert into public.pricing_config (
  id,
  star_price_usd,
  premium_3_usd,
  premium_6_usd,
  premium_12_usd,
  gram_price_usd
)
values ('default', 0.018000, 12.99, 17.99, 29.99, 1.5000)
on conflict (id) do nothing;

create table if not exists public.stars_orders (
  order_id text primary key check (order_id ~ '^[A-Za-z0-9_-]{4,64}$'),
  buyer_tg_id text not null check (buyer_tg_id ~ '^[0-9]{1,32}$'),
  buyer_name text not null default '' check (char_length(buyer_name) <= 128),
  buyer_username text not null default '' check (char_length(buyer_username) <= 64),
  product text not null check (product in ('stars', 'premium')),
  recipient text not null check (recipient ~ '^@[A-Za-z0-9_]{5,32}$'),
  quantity bigint not null check (
    (product = 'stars' and quantity >= 50 and quantity <= 10000000) or
    (product = 'premium' and quantity in (3, 6, 12))
  ),
  coin text not null check (coin in ('GRAM', 'USDT', 'USDC')),
  network text not null check (network in ('ton', 'polygon', 'ethereum', 'bsc', 'tron', 'base')),
  decimals smallint not null check (decimals in (6, 9, 18)),
  amount text not null check (char_length(amount) between 1 and 40),
  amount_units text not null check (amount_units ~ '^[0-9]+$'),
  usd_amount numeric(14, 4) not null check (usd_amount > 0),
  pay_address text not null check (char_length(pay_address) between 1 and 128),
  tx_hash text check (tx_hash is null or char_length(tx_hash) between 16 and 160),
  tx_url text check (tx_url is null or char_length(tx_url) <= 256),
  status text not null default 'awaiting_payment' check (
    status in ('awaiting_payment', 'paid_pending_delivery', 'delivered', 'rejected', 'expired')
  ),
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 500),
  admin_message_id bigint,
  admin_processed_by text check (admin_processed_by is null or char_length(admin_processed_by) <= 32),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stars_orders_buyer_created
  on public.stars_orders (buyer_tg_id, created_at desc);

create index if not exists idx_stars_orders_active_route
  on public.stars_orders (coin, network, expires_at)
  where status = 'awaiting_payment';

create table if not exists public.used_tx_hashes (
  tx_key text primary key,
  order_id text not null references public.stars_orders (order_id) on delete restrict,
  network text not null check (network in ('ton', 'polygon', 'ethereum', 'bsc', 'tron', 'base')),
  tx_hash text not null check (char_length(tx_hash) between 16 and 160),
  created_at timestamptz not null default now()
);

create index if not exists idx_used_tx_hashes_order_id
  on public.used_tx_hashes (order_id);

create table if not exists public.pending_rejects (
  admin_tg_id text primary key check (admin_tg_id ~ '^[0-9]{1,32}$'),
  order_id text not null references public.stars_orders (order_id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security on every table with NO public policies
alter table public.pricing_config enable row level security;
alter table public.stars_orders enable row level security;
alter table public.used_tx_hashes enable row level security;
alter table public.pending_rejects enable row level security;

-- Defense in depth: revoke direct access from client roles (only service_role bypasses RLS)
revoke all on table public.pricing_config from anon, authenticated;
revoke all on table public.stars_orders from anon, authenticated;
revoke all on table public.used_tx_hashes from anon, authenticated;
revoke all on table public.pending_rejects from anon, authenticated;
