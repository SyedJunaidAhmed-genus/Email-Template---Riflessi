-- Holdout session facts (SPEC 4.4 / 0.10). Orders/revenue filled later by attribution.

create table if not exists daily_holdout_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  report_date date not null,
  holdout_sessions integer not null default 0,
  exposed_sessions integer not null default 0,
  holdout_orders integer not null default 0,
  exposed_orders integer not null default 0,
  holdout_revenue numeric(14,2) not null default 0,
  exposed_revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, campaign_id, report_date)
);

create or replace function bump_holdout_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_date date,
  p_holdout_sessions integer default 0,
  p_exposed_sessions integer default 0,
  p_holdout_orders integer default 0,
  p_exposed_orders integer default 0,
  p_holdout_revenue numeric default 0,
  p_exposed_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_holdout_facts (
    shop_id, campaign_id, report_date,
    holdout_sessions, exposed_sessions,
    holdout_orders, exposed_orders,
    holdout_revenue, exposed_revenue, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_date,
    p_holdout_sessions, p_exposed_sessions,
    p_holdout_orders, p_exposed_orders,
    p_holdout_revenue, p_exposed_revenue, now()
  )
  on conflict (shop_id, campaign_id, report_date)
  do update set
    holdout_sessions = daily_holdout_facts.holdout_sessions + excluded.holdout_sessions,
    exposed_sessions = daily_holdout_facts.exposed_sessions + excluded.exposed_sessions,
    holdout_orders = daily_holdout_facts.holdout_orders + excluded.holdout_orders,
    exposed_orders = daily_holdout_facts.exposed_orders + excluded.exposed_orders,
    holdout_revenue = daily_holdout_facts.holdout_revenue + excluded.holdout_revenue,
    exposed_revenue = daily_holdout_facts.exposed_revenue + excluded.exposed_revenue,
    updated_at = now();
end;
$$;

alter table daily_holdout_facts enable row level security;
