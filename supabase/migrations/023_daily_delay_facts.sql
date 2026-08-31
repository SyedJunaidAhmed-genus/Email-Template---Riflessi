-- Per-shop delay-bucket facts for Auto delay (SPEC 12.2).
-- Grain is shop × delay seconds × day. No personal data.

create table if not exists daily_delay_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  delay_seconds integer not null,
  report_date date not null,
  impressions integer not null default 0,
  submits integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, delay_seconds, report_date)
);

alter table daily_delay_facts enable row level security;

create or replace function bump_delay_facts(
  p_shop_id uuid,
  p_delay_seconds integer,
  p_date date,
  p_impressions integer default 0,
  p_submits integer default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_delay_facts (shop_id, delay_seconds, report_date, impressions, submits, updated_at)
  values (p_shop_id, p_delay_seconds, p_date, p_impressions, p_submits, now())
  on conflict (shop_id, delay_seconds, report_date)
  do update set
    impressions = daily_delay_facts.impressions + excluded.impressions,
    submits = daily_delay_facts.submits + excluded.submits,
    updated_at = now();
end;
$$;
