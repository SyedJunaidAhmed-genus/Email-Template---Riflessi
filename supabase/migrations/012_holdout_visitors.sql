-- Logged-in holdout visitors so later orders can be attributed (SPEC 14.1 / 6.6).

create table if not exists holdout_visitors (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  visitor_id text not null,
  shopify_customer_id text,
  created_at timestamptz not null default now(),
  primary key (shop_id, campaign_id, visitor_id)
);

create index if not exists holdout_visitors_customer_idx
  on holdout_visitors (shop_id, shopify_customer_id)
  where shopify_customer_id is not null;
