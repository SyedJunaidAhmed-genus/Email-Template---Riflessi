-- SPEC 15.8: slice facts carry revenue and duration so filtered game RPI is real.
-- Funnel later hops use daily_step_slice_facts for country / UTM / page type.

alter table daily_slice_facts
  add column if not exists attributed_revenue numeric(14,2) not null default 0,
  add column if not exists duration_counts integer[] not null default array_fill(0, ARRAY[16]);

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
  p_sms integer default 0,
  p_revenue numeric default 0,
  p_duration_bucket integer default -1
)
returns void
language plpgsql
as $$
declare
  counts integer[];
begin
  counts := array_fill(0, ARRAY[16]);
  if p_duration_bucket >= 0 and p_duration_bucket <= 15 then
    counts[p_duration_bucket + 1] := 1;
  end if;

  insert into daily_slice_facts (
    shop_id, campaign_id, variant_id, report_date, device, visitor_type,
    country, utm_source, utm_medium, utm_campaign, page_type,
    impressions, game_starts, game_completes, submits, emails_captured, sms_captured,
    attributed_revenue, duration_counts, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_variant_id, p_date, p_device, p_visitor_type,
    p_country, p_utm_source, p_utm_medium, p_utm_campaign, p_page_type,
    p_impressions, p_game_starts, p_game_completes, p_submits, p_emails, p_sms,
    p_revenue, counts, now()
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
    attributed_revenue = daily_slice_facts.attributed_revenue + excluded.attributed_revenue,
    duration_counts = ARRAY[
      coalesce(daily_slice_facts.duration_counts[1], 0) + coalesce(excluded.duration_counts[1], 0),
      coalesce(daily_slice_facts.duration_counts[2], 0) + coalesce(excluded.duration_counts[2], 0),
      coalesce(daily_slice_facts.duration_counts[3], 0) + coalesce(excluded.duration_counts[3], 0),
      coalesce(daily_slice_facts.duration_counts[4], 0) + coalesce(excluded.duration_counts[4], 0),
      coalesce(daily_slice_facts.duration_counts[5], 0) + coalesce(excluded.duration_counts[5], 0),
      coalesce(daily_slice_facts.duration_counts[6], 0) + coalesce(excluded.duration_counts[6], 0),
      coalesce(daily_slice_facts.duration_counts[7], 0) + coalesce(excluded.duration_counts[7], 0),
      coalesce(daily_slice_facts.duration_counts[8], 0) + coalesce(excluded.duration_counts[8], 0),
      coalesce(daily_slice_facts.duration_counts[9], 0) + coalesce(excluded.duration_counts[9], 0),
      coalesce(daily_slice_facts.duration_counts[10], 0) + coalesce(excluded.duration_counts[10], 0),
      coalesce(daily_slice_facts.duration_counts[11], 0) + coalesce(excluded.duration_counts[11], 0),
      coalesce(daily_slice_facts.duration_counts[12], 0) + coalesce(excluded.duration_counts[12], 0),
      coalesce(daily_slice_facts.duration_counts[13], 0) + coalesce(excluded.duration_counts[13], 0),
      coalesce(daily_slice_facts.duration_counts[14], 0) + coalesce(excluded.duration_counts[14], 0),
      coalesce(daily_slice_facts.duration_counts[15], 0) + coalesce(excluded.duration_counts[15], 0),
      coalesce(daily_slice_facts.duration_counts[16], 0) + coalesce(excluded.duration_counts[16], 0)
    ],
    updated_at = now();
end;
$$;

create table if not exists daily_step_slice_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  step_id text not null,
  report_date date not null,
  device text not null default 'all',
  visitor_type text not null default 'all',
  country text not null default '',
  utm_source text not null default '',
  utm_medium text not null default '',
  utm_campaign text not null default '',
  page_type text not null default '',
  views integer not null default 0,
  advances integer not null default 0,
  exits integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (
    shop_id, variant_id, step_id, report_date, device, visitor_type,
    country, utm_source, utm_medium, utm_campaign, page_type
  )
);
create index if not exists daily_step_slice_facts_shop_date_idx
  on daily_step_slice_facts (shop_id, report_date desc);

alter table daily_step_slice_facts enable row level security;

create or replace function bump_step_slice_facts(
  p_shop_id uuid,
  p_variant_id uuid,
  p_step_id text,
  p_date date,
  p_device text default 'all',
  p_visitor_type text default 'all',
  p_country text default '',
  p_utm_source text default '',
  p_utm_medium text default '',
  p_utm_campaign text default '',
  p_page_type text default '',
  p_views integer default 0,
  p_advances integer default 0,
  p_exits integer default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_step_slice_facts (
    shop_id, variant_id, step_id, report_date, device, visitor_type,
    country, utm_source, utm_medium, utm_campaign, page_type,
    views, advances, exits, updated_at
  )
  values (
    p_shop_id, p_variant_id, p_step_id, p_date, p_device, p_visitor_type,
    p_country, p_utm_source, p_utm_medium, p_utm_campaign, p_page_type,
    p_views, p_advances, p_exits, now()
  )
  on conflict (
    shop_id, variant_id, step_id, report_date, device, visitor_type,
    country, utm_source, utm_medium, utm_campaign, page_type
  )
  do update set
    views = daily_step_slice_facts.views + excluded.views,
    advances = daily_step_slice_facts.advances + excluded.advances,
    exits = daily_step_slice_facts.exits + excluded.exits,
    updated_at = now();
end;
$$;
