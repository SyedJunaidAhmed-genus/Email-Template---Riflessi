-- Dashboards read daily_*_facts only (SPEC 15.10). Attributed revenue is
-- rolled up when an order is attributed, never scanned from attributed_orders.

alter table daily_campaign_facts
  add column if not exists attributed_revenue numeric(14,2) not null default 0;

alter table daily_shop_facts
  add column if not exists attributed_revenue numeric(14,2) not null default 0;

create or replace function bump_attributed_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_date date,
  p_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_campaign_facts (
    shop_id, campaign_id, report_date, attributed_revenue, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_date, p_revenue, now()
  )
  on conflict (shop_id, campaign_id, report_date)
  do update set
    attributed_revenue = daily_campaign_facts.attributed_revenue + excluded.attributed_revenue,
    updated_at = now();

  insert into daily_shop_facts (
    shop_id, report_date, attributed_revenue, updated_at
  )
  values (
    p_shop_id, p_date, p_revenue, now()
  )
  on conflict (shop_id, report_date)
  do update set
    attributed_revenue = daily_shop_facts.attributed_revenue + excluded.attributed_revenue,
    updated_at = now();
end;
$$;
