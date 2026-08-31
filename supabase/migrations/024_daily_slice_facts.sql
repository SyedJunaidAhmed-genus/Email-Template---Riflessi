-- Report slice facts (SPEC 15.8). Country / UTM / page type without scanning events.

alter table subscribers
  add column if not exists country_code text not null default '',
  add column if not exists page_type text not null default '';

alter table report_attributed_orders
  add column if not exists country_code text not null default '',
  add column if not exists page_type text not null default '',
  add column if not exists utm_source text not null default '',
  add column if not exists utm_medium text not null default '',
  add column if not exists utm_campaign text not null default '';

create table if not exists daily_slice_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  report_date date not null,
  device text not null default 'all' check (device in ('all','mobile','desktop','tablet')),
  visitor_type text not null default 'all' check (visitor_type in ('all','new','returning')),
  country text not null default '',
  utm_source text not null default '',
  utm_medium text not null default '',
  utm_campaign text not null default '',
  page_type text not null default '',
  impressions integer not null default 0,
  game_starts integer not null default 0,
  game_completes integer not null default 0,
  submits integer not null default 0,
  emails_captured integer not null default 0,
  sms_captured integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (
    shop_id, variant_id, report_date, device, visitor_type,
    country, utm_source, utm_medium, utm_campaign, page_type
  )
);
create index if not exists daily_slice_facts_shop_date_idx
  on daily_slice_facts (shop_id, report_date desc);
create index if not exists daily_slice_facts_campaign_idx
  on daily_slice_facts (shop_id, campaign_id, report_date desc);

alter table daily_slice_facts enable row level security;

create or replace function bump_slice_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_variant_id uuid,
  p_date date,
  p_device text default 'all',
  p_visitor_type text default 'all',
  p_country text default '',
  p_utm_source text default '',
  p_utm_medium text default '',
  p_utm_campaign text default '',
  p_page_type text default '',
  p_impressions integer default 0,
  p_game_starts integer default 0,
  p_game_completes integer default 0,
  p_submits integer default 0,
  p_emails integer default 0,
  p_sms integer default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_slice_facts (
    shop_id, campaign_id, variant_id, report_date, device, visitor_type,
    country, utm_source, utm_medium, utm_campaign, page_type,
    impressions, game_starts, game_completes, submits, emails_captured, sms_captured, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_variant_id, p_date, p_device, p_visitor_type,
    p_country, p_utm_source, p_utm_medium, p_utm_campaign, p_page_type,
    p_impressions, p_game_starts, p_game_completes, p_submits, p_emails, p_sms, now()
  )
  on conflict (
    shop_id, variant_id, report_date, device, visitor_type,
    country, utm_source, utm_medium, utm_campaign, page_type
  )
  do update set
    impressions = daily_slice_facts.impressions + excluded.impressions,
    game_starts = daily_slice_facts.game_starts + excluded.game_starts,
    game_completes = daily_slice_facts.game_completes + excluded.game_completes,
    submits = daily_slice_facts.submits + excluded.submits,
    emails_captured = daily_slice_facts.emails_captured + excluded.emails_captured,
    sms_captured = daily_slice_facts.sms_captured + excluded.sms_captured,
    updated_at = now();
end;
$$;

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
    game_id, code_used, attribution_type,
    country_code, page_type, utm_source, utm_medium, utm_campaign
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
    ao.attribution_type,
    coalesce(s.country_code, ''),
    coalesce(s.page_type, ''),
    coalesce(s.utm->>'utm_source', ''),
    coalesce(s.utm->>'utm_medium', ''),
    coalesce(s.utm->>'utm_campaign', '')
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
