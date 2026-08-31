-- Attribution reports (SPEC 15.6 / 15.10). Dashboards read these tables,
-- never subscribers or attributed_orders. refresh_attribution_reports is the nightly rebuild.

create table if not exists daily_shop_order_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  report_date date not null,
  orders integer not null default 0,
  revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, report_date)
);

alter table daily_shop_order_facts enable row level security;

create or replace function bump_shop_order_facts(
  p_shop_id uuid,
  p_date date,
  p_orders integer default 0,
  p_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_shop_order_facts (shop_id, report_date, orders, revenue, updated_at)
  values (p_shop_id, p_date, p_orders, p_revenue, now())
  on conflict (shop_id, report_date)
  do update set
    orders = daily_shop_order_facts.orders + excluded.orders,
    revenue = daily_shop_order_facts.revenue + excluded.revenue,
    updated_at = now();
end;
$$;

create table if not exists report_attributed_orders (
  shop_id uuid not null references shops(id) on delete cascade,
  shopify_order_id text not null,
  ordered_at timestamptz not null,
  order_total numeric(14,2) not null default 0,
  currency_code text,
  subscriber_email text,
  campaign_id uuid,
  campaign_name text not null default '',
  variant_id uuid,
  variant_name text not null default '',
  game_id text not null default '',
  code_used text not null default '',
  attribution_type text not null
    check (attribution_type in ('code', 'signup_window')),
  primary key (shop_id, shopify_order_id)
);
create index if not exists report_attributed_orders_ordered_idx
  on report_attributed_orders (shop_id, ordered_at desc);
create index if not exists report_attributed_orders_campaign_idx
  on report_attributed_orders (shop_id, campaign_id, ordered_at desc);

alter table report_attributed_orders enable row level security;

create table if not exists report_ltv_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  capture_month date not null,
  campaign_id uuid not null,
  campaign_name text not null default '',
  game_id text not null default '',
  subscribers integer not null default 0,
  orders integer not null default 0,
  revenue numeric(14,2) not null default 0,
  primary key (shop_id, capture_month, campaign_id, game_id)
);
create index if not exists report_ltv_facts_month_idx
  on report_ltv_facts (shop_id, capture_month desc);

alter table report_ltv_facts enable row level security;

create table if not exists daily_code_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  reward_id uuid not null references rewards(id) on delete cascade,
  report_date date not null,
  issued integer not null default 0,
  redeemed integer not null default 0,
  revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, reward_id, report_date)
);

alter table daily_code_facts enable row level security;

create or replace function refresh_attribution_reports(p_shop_id uuid)
returns void
language plpgsql
as $$
declare
  unknown_campaign uuid := '00000000-0000-0000-0000-000000000000';
begin
  delete from report_attributed_orders where shop_id = p_shop_id;
  insert into report_attributed_orders (
    shop_id, shopify_order_id, ordered_at, order_total, currency_code,
    subscriber_email, campaign_id, campaign_name, variant_id, variant_name,
    game_id, code_used, attribution_type
  )
  select
    ao.shop_id,
    ao.shopify_order_id,
    ao.ordered_at,
    ao.order_total,
    ao.currency_code,
    coalesce(s.email::text, ''),
    ao.campaign_id,
    coalesce(c.name, ''),
    ao.variant_id,
    coalesce(v.name, ''),
    coalesce(nullif(s.game_played, ''), v.primary_game_id, ''),
    coalesce(ic.code, ''),
    ao.attribution_type
  from attributed_orders ao
  left join subscribers s on s.id = ao.subscriber_id
  left join campaigns c on c.id = ao.campaign_id
  left join variants v on v.id = ao.variant_id
  left join issued_codes ic on ic.id = ao.issued_code_id
  where ao.shop_id = p_shop_id
    and ao.attribution_type in ('code', 'signup_window');

  delete from report_ltv_facts where shop_id = p_shop_id;
  insert into report_ltv_facts (
    shop_id, capture_month, campaign_id, campaign_name, game_id,
    subscribers, orders, revenue
  )
  select
    ao.shop_id,
    date_trunc('month', s.created_at)::date,
    coalesce(ao.campaign_id, unknown_campaign),
    coalesce(c.name, ''),
    coalesce(nullif(s.game_played, ''), v.primary_game_id, ''),
    count(distinct ao.subscriber_id)::integer,
    count(*)::integer,
    coalesce(sum(ao.order_total), 0)
  from attributed_orders ao
  join subscribers s on s.id = ao.subscriber_id
  left join campaigns c on c.id = ao.campaign_id
  left join variants v on v.id = ao.variant_id
  where ao.shop_id = p_shop_id
    and ao.attribution_type in ('code', 'signup_window')
  group by 1, 2, 3, 4, 5;

  delete from daily_code_facts where shop_id = p_shop_id;
  insert into daily_code_facts (
    shop_id, reward_id, report_date, issued, redeemed, revenue, updated_at
  )
  select
    days.shop_id,
    days.reward_id,
    days.report_date,
    coalesce(iss.issued, 0),
    coalesce(red.redeemed, 0),
    coalesce(red.revenue, 0),
    now()
  from (
    select shop_id, reward_id, (issued_at at time zone 'utc')::date as report_date
      from issued_codes
      where shop_id = p_shop_id and subscriber_id is not null
    union
    select shop_id, reward_id, (redeemed_at at time zone 'utc')::date
      from issued_codes
      where shop_id = p_shop_id and redeemed_at is not null
  ) days
  left join (
    select shop_id, reward_id, (issued_at at time zone 'utc')::date as report_date,
           count(*)::integer as issued
      from issued_codes
      where shop_id = p_shop_id and subscriber_id is not null
      group by 1, 2, 3
  ) iss using (shop_id, reward_id, report_date)
  left join (
    select shop_id, reward_id, (redeemed_at at time zone 'utc')::date as report_date,
           count(*)::integer as redeemed,
           coalesce(sum(redeemed_order_total), 0) as revenue
      from issued_codes
      where shop_id = p_shop_id and redeemed_at is not null
      group by 1, 2, 3
  ) red using (shop_id, reward_id, report_date);
end;
$$;
