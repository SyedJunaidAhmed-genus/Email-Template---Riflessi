-- SPEC 15.8: Answers, codes, and LTV must honour the same filters as other reports
-- without scanning subscribers or attributed_orders from dashboard loaders.

alter table subscribers
  add column if not exists visitor_type text not null default '';

alter table report_attributed_orders
  add column if not exists device text not null default '',
  add column if not exists visitor_type text not null default '';

alter table report_ltv_facts drop constraint if exists report_ltv_facts_pkey;
alter table report_ltv_facts
  add column if not exists variant_id uuid not null default '00000000-0000-0000-0000-000000000000',
  add column if not exists device text not null default 'all',
  add column if not exists visitor_type text not null default 'all',
  add column if not exists country_code text not null default '',
  add column if not exists page_type text not null default '',
  add column if not exists utm_source text not null default '',
  add column if not exists utm_medium text not null default '',
  add column if not exists utm_campaign text not null default '';
alter table report_ltv_facts add primary key (
  shop_id, capture_month, campaign_id, variant_id, game_id,
  device, visitor_type, country_code, page_type, utm_source, utm_medium, utm_campaign
);

create table if not exists daily_code_slice_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  reward_id uuid not null references rewards(id) on delete cascade,
  report_date date not null,
  campaign_id uuid not null default '00000000-0000-0000-0000-000000000000',
  variant_id uuid not null default '00000000-0000-0000-0000-000000000000',
  device text not null default 'all',
  visitor_type text not null default 'all',
  country text not null default '',
  utm_source text not null default '',
  utm_medium text not null default '',
  utm_campaign text not null default '',
  page_type text not null default '',
  issued integer not null default 0,
  redeemed integer not null default 0,
  revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (
    shop_id, reward_id, report_date, campaign_id, variant_id,
    device, visitor_type, country, utm_source, utm_medium, utm_campaign, page_type
  )
);
create index if not exists daily_code_slice_facts_shop_date_idx
  on daily_code_slice_facts (shop_id, report_date desc);

alter table daily_code_slice_facts enable row level security;

create table if not exists daily_answer_slice_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  step_id text not null,
  answer_key text not null,
  report_date date not null,
  question_key text not null default '',
  device text not null default 'all',
  visitor_type text not null default 'all',
  country text not null default '',
  utm_source text not null default '',
  utm_medium text not null default '',
  utm_campaign text not null default '',
  page_type text not null default '',
  count integer not null default 0,
  submits integer not null default 0,
  attributed_revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (
    shop_id, variant_id, step_id, answer_key, report_date,
    device, visitor_type, country, utm_source, utm_medium, utm_campaign, page_type
  )
);
create index if not exists daily_answer_slice_facts_shop_date_idx
  on daily_answer_slice_facts (shop_id, report_date desc);

alter table daily_answer_slice_facts enable row level security;

create or replace function bump_answer_slice_facts(
  p_shop_id uuid,
  p_variant_id uuid,
  p_step_id text,
  p_answer_key text,
  p_date date,
  p_question_key text default '',
  p_device text default 'all',
  p_visitor_type text default 'all',
  p_country text default '',
  p_utm_source text default '',
  p_utm_medium text default '',
  p_utm_campaign text default '',
  p_page_type text default '',
  p_count integer default 0,
  p_submits integer default 0,
  p_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_answer_slice_facts (
    shop_id, variant_id, step_id, answer_key, report_date, question_key,
    device, visitor_type, country, utm_source, utm_medium, utm_campaign, page_type,
    count, submits, attributed_revenue, updated_at
  )
  values (
    p_shop_id, p_variant_id, p_step_id, p_answer_key, p_date, p_question_key,
    p_device, p_visitor_type, p_country, p_utm_source, p_utm_medium, p_utm_campaign, p_page_type,
    p_count, p_submits, p_revenue, now()
  )
  on conflict (
    shop_id, variant_id, step_id, answer_key, report_date,
    device, visitor_type, country, utm_source, utm_medium, utm_campaign, page_type
  )
  do update set
    question_key = case
      when excluded.question_key <> '' then excluded.question_key
      else daily_answer_slice_facts.question_key
    end,
    count = daily_answer_slice_facts.count + excluded.count,
    submits = daily_answer_slice_facts.submits + excluded.submits,
    attributed_revenue = daily_answer_slice_facts.attributed_revenue + excluded.attributed_revenue,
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
    country_code, page_type, utm_source, utm_medium, utm_campaign,
    device, visitor_type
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
    coalesce(s.utm->>'utm_campaign', ''),
    coalesce(s.device, ''),
    coalesce(s.visitor_type, '')
  from attributed_orders ao
  left join subscribers s on s.id = ao.subscriber_id
  left join campaigns c on c.id = ao.campaign_id
  left join variants v on v.id = ao.variant_id
  left join issued_codes ic on ic.id = ao.issued_code_id
  where ao.shop_id = p_shop_id
    and ao.attribution_type in ('code', 'signup_window');

  delete from report_ltv_facts where shop_id = p_shop_id;
  insert into report_ltv_facts (
    shop_id, capture_month, campaign_id, campaign_name, variant_id, game_id,
    device, visitor_type, country_code, page_type, utm_source, utm_medium, utm_campaign,
    subscribers, orders, revenue
  )
  select
    ao.shop_id,
    date_trunc('month', s.created_at)::date,
    coalesce(ao.campaign_id, unknown_campaign),
    coalesce(c.name, ''),
    coalesce(ao.variant_id, unknown_campaign),
    coalesce(nullif(s.game_played, ''), v.primary_game_id, ''),
    coalesce(nullif(s.device, ''), 'all'),
    coalesce(nullif(s.visitor_type, ''), 'all'),
    coalesce(s.country_code, ''),
    coalesce(s.page_type, ''),
    coalesce(s.utm->>'utm_source', ''),
    coalesce(s.utm->>'utm_medium', ''),
    coalesce(s.utm->>'utm_campaign', ''),
    count(distinct ao.subscriber_id)::integer,
    count(*)::integer,
    coalesce(sum(ao.order_total), 0)
  from attributed_orders ao
  join subscribers s on s.id = ao.subscriber_id
  left join campaigns c on c.id = ao.campaign_id
  left join variants v on v.id = ao.variant_id
  where ao.shop_id = p_shop_id
    and ao.attribution_type in ('code', 'signup_window')
  group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13;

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

  delete from daily_code_slice_facts where shop_id = p_shop_id;
  insert into daily_code_slice_facts (
    shop_id, reward_id, report_date, campaign_id, variant_id,
    device, visitor_type, country, utm_source, utm_medium, utm_campaign, page_type,
    issued, redeemed, revenue, updated_at
  )
  select
    days.shop_id,
    days.reward_id,
    days.report_date,
    days.campaign_id,
    days.variant_id,
    days.device,
    days.visitor_type,
    days.country,
    days.utm_source,
    days.utm_medium,
    days.utm_campaign,
    days.page_type,
    coalesce(iss.issued, 0),
    coalesce(red.redeemed, 0),
    coalesce(red.revenue, 0),
    now()
  from (
    select
      ic.shop_id,
      ic.reward_id,
      (ic.issued_at at time zone 'utc')::date as report_date,
      coalesce(ic.campaign_id, s.campaign_id, unknown_campaign) as campaign_id,
      coalesce(ic.variant_id, s.variant_id, unknown_campaign) as variant_id,
      coalesce(nullif(s.device, ''), 'all') as device,
      coalesce(nullif(s.visitor_type, ''), 'all') as visitor_type,
      coalesce(s.country_code, '') as country,
      coalesce(s.utm->>'utm_source', '') as utm_source,
      coalesce(s.utm->>'utm_medium', '') as utm_medium,
      coalesce(s.utm->>'utm_campaign', '') as utm_campaign,
      coalesce(s.page_type, '') as page_type
    from issued_codes ic
    left join subscribers s on s.id = ic.subscriber_id
    where ic.shop_id = p_shop_id and ic.subscriber_id is not null
    union
    select
      ic.shop_id,
      ic.reward_id,
      (ic.redeemed_at at time zone 'utc')::date,
      coalesce(ic.campaign_id, s.campaign_id, unknown_campaign),
      coalesce(ic.variant_id, s.variant_id, unknown_campaign),
      coalesce(nullif(s.device, ''), 'all'),
      coalesce(nullif(s.visitor_type, ''), 'all'),
      coalesce(s.country_code, ''),
      coalesce(s.utm->>'utm_source', ''),
      coalesce(s.utm->>'utm_medium', ''),
      coalesce(s.utm->>'utm_campaign', ''),
      coalesce(s.page_type, '')
    from issued_codes ic
    left join subscribers s on s.id = ic.subscriber_id
    where ic.shop_id = p_shop_id and ic.redeemed_at is not null
  ) days
  left join (
    select
      ic.shop_id,
      ic.reward_id,
      (ic.issued_at at time zone 'utc')::date as report_date,
      coalesce(ic.campaign_id, s.campaign_id, unknown_campaign) as campaign_id,
      coalesce(ic.variant_id, s.variant_id, unknown_campaign) as variant_id,
      coalesce(nullif(s.device, ''), 'all') as device,
      coalesce(nullif(s.visitor_type, ''), 'all') as visitor_type,
      coalesce(s.country_code, '') as country,
      coalesce(s.utm->>'utm_source', '') as utm_source,
      coalesce(s.utm->>'utm_medium', '') as utm_medium,
      coalesce(s.utm->>'utm_campaign', '') as utm_campaign,
      coalesce(s.page_type, '') as page_type,
      count(*)::integer as issued
    from issued_codes ic
    left join subscribers s on s.id = ic.subscriber_id
    where ic.shop_id = p_shop_id and ic.subscriber_id is not null
    group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
  ) iss using (
    shop_id, reward_id, report_date, campaign_id, variant_id,
    device, visitor_type, country, utm_source, utm_medium, utm_campaign, page_type
  )
  left join (
    select
      ic.shop_id,
      ic.reward_id,
      (ic.redeemed_at at time zone 'utc')::date as report_date,
      coalesce(ic.campaign_id, s.campaign_id, unknown_campaign) as campaign_id,
      coalesce(ic.variant_id, s.variant_id, unknown_campaign) as variant_id,
      coalesce(nullif(s.device, ''), 'all') as device,
      coalesce(nullif(s.visitor_type, ''), 'all') as visitor_type,
      coalesce(s.country_code, '') as country,
      coalesce(s.utm->>'utm_source', '') as utm_source,
      coalesce(s.utm->>'utm_medium', '') as utm_medium,
      coalesce(s.utm->>'utm_campaign', '') as utm_campaign,
      coalesce(s.page_type, '') as page_type,
      count(*)::integer as redeemed,
      coalesce(sum(ic.redeemed_order_total), 0) as revenue
    from issued_codes ic
    left join subscribers s on s.id = ic.subscriber_id
    where ic.shop_id = p_shop_id and ic.redeemed_at is not null
    group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
  ) red using (
    shop_id, reward_id, report_date, campaign_id, variant_id,
    device, visitor_type, country, utm_source, utm_medium, utm_campaign, page_type
  );
end;
$$;
