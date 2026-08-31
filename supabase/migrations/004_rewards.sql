-- Rewards and issued discount codes (SPEC 4.3).

create table if not exists rewards (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null,
  kind text not null
    check (kind in ('percentage', 'fixed_amount', 'free_shipping', 'message_only')),
  value numeric(12,2),
  currency_code text,
  code_mode text not null default 'unique'
    check (code_mode in ('unique', 'shared')),
  shared_code text,
  code_prefix text not null default 'WELCOME',
  minimum_subtotal numeric(12,2),
  applies_to jsonb not null default '{"scope":"all"}'::jsonb,
  expires_after_hours integer,
  usage_limit integer default 1,
  combines_with jsonb not null default
    '{"orderDiscounts":false,"productDiscounts":false,"shippingDiscounts":true}'::jsonb,
  shopify_price_rule_id text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rewards_shop_idx on rewards (shop_id, is_active);
create trigger rewards_updated_at before update on rewards
  for each row execute function set_updated_at();

create table if not exists issued_codes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  reward_id uuid not null references rewards(id) on delete cascade,
  subscriber_id uuid references subscribers(id) on delete set null,
  campaign_id uuid references campaigns(id) on delete set null,
  variant_id uuid references variants(id) on delete set null,
  code text not null,
  shopify_discount_id text,
  issued_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_order_id text,
  redeemed_order_total numeric(14,2),
  expires_at timestamptz
);
create unique index if not exists issued_codes_shop_code_uidx
  on issued_codes (shop_id, code);
create index if not exists issued_codes_subscriber_idx
  on issued_codes (shop_id, subscriber_id);
create index if not exists issued_codes_unredeemed_idx
  on issued_codes (shop_id, issued_at desc) where redeemed_at is null;

alter table rewards enable row level security;
alter table issued_codes enable row level security;
