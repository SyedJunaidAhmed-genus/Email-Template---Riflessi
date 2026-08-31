-- Orders attributed to a signup or a code (SPEC 4.6).

create table if not exists attributed_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  shopify_order_id text not null,
  subscriber_id uuid references subscribers(id) on delete set null,
  campaign_id uuid references campaigns(id) on delete set null,
  variant_id uuid references variants(id) on delete set null,
  issued_code_id uuid references issued_codes(id) on delete set null,
  attribution_type text not null
    check (attribution_type in ('code', 'signup_window', 'holdout_control')),
  order_total numeric(14,2) not null default 0,
  currency_code text,
  ordered_at timestamptz not null,
  created_at timestamptz not null default now()
);
create unique index if not exists attributed_orders_shop_order_uidx
  on attributed_orders (shop_id, shopify_order_id);
create index if not exists attributed_orders_campaign_idx
  on attributed_orders (shop_id, campaign_id, ordered_at desc);

alter table attributed_orders enable row level security;
