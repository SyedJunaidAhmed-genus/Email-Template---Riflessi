-- Funnel report (SPEC 15.5). Step order is denormalised on variants.
-- Step facts are keyed by device and visitor type so report filters stay on daily_*_facts.

alter table variants
  add column if not exists funnel_steps jsonb not null default '[]'::jsonb;

alter table daily_step_facts
  add column if not exists device text not null default 'all'
    check (device in ('all','mobile','desktop','tablet'));

alter table daily_step_facts
  add column if not exists visitor_type text not null default 'all'
    check (visitor_type in ('all','new','returning'));

alter table daily_step_facts drop constraint if exists daily_step_facts_pkey;
alter table daily_step_facts
  add primary key (shop_id, variant_id, step_id, report_date, device, visitor_type);

create or replace function bump_step_facts(
  p_shop_id uuid,
  p_variant_id uuid,
  p_step_id text,
  p_date date,
  p_device text default 'all',
  p_visitor_type text default 'all',
  p_views integer default 0,
  p_advances integer default 0,
  p_exits integer default 0
)
returns void
language plpgsql
as $$
declare
  d text;
  v text;
  devices text[];
  visitors text[];
begin
  if p_device is distinct from 'all' then
    devices := array[p_device, 'all'];
  else
    devices := array['all'];
  end if;
  if p_visitor_type is distinct from 'all' then
    visitors := array[p_visitor_type, 'all'];
  else
    visitors := array['all'];
  end if;

  foreach d in array devices loop
    foreach v in array visitors loop
      insert into daily_step_facts (
        shop_id, variant_id, step_id, report_date, device, visitor_type,
        views, advances, exits, updated_at
      )
      values (
        p_shop_id, p_variant_id, p_step_id, p_date, d, v,
        p_views, p_advances, p_exits, now()
      )
      on conflict (shop_id, variant_id, step_id, report_date, device, visitor_type)
      do update set
        views = daily_step_facts.views + excluded.views,
        advances = daily_step_facts.advances + excluded.advances,
        exits = daily_step_facts.exits + excluded.exits,
        updated_at = now();
    end loop;
  end loop;
end;
$$;
