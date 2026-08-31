-- Game report facts (SPEC 15.4). Grain is variant × day × device × visitor type.
-- Reports join variants.primary_game_id. They never parse documents or scan events.

create table if not exists daily_game_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  report_date date not null,
  device text not null default 'all' check (device in ('all','mobile','desktop','tablet')),
  visitor_type text not null default 'all' check (visitor_type in ('all','new','returning')),
  impressions integer not null default 0,
  game_starts integer not null default 0,
  game_completes integer not null default 0,
  submits integer not null default 0,
  emails_captured integer not null default 0,
  attributed_revenue numeric(14,2) not null default 0,
  duration_b0 integer not null default 0,
  duration_b1 integer not null default 0,
  duration_b2 integer not null default 0,
  duration_b3 integer not null default 0,
  duration_b4 integer not null default 0,
  duration_b5 integer not null default 0,
  duration_b6 integer not null default 0,
  duration_b7 integer not null default 0,
  duration_b8 integer not null default 0,
  duration_b9 integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, variant_id, report_date, device, visitor_type)
);

create index if not exists daily_game_facts_shop_date_idx
  on daily_game_facts (shop_id, report_date desc);

alter table daily_game_facts enable row level security;

create or replace function bump_game_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_variant_id uuid,
  p_date date,
  p_device text default 'all',
  p_visitor_type text default 'all',
  p_impressions integer default 0,
  p_game_starts integer default 0,
  p_game_completes integer default 0,
  p_submits integer default 0,
  p_emails integer default 0,
  p_revenue numeric default 0,
  p_duration_bucket integer default -1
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
      insert into daily_game_facts (
        shop_id, campaign_id, variant_id, report_date, device, visitor_type,
        impressions, game_starts, game_completes, submits, emails_captured,
        attributed_revenue,
        duration_b0, duration_b1, duration_b2, duration_b3, duration_b4,
        duration_b5, duration_b6, duration_b7, duration_b8, duration_b9,
        updated_at
      )
      values (
        p_shop_id, p_campaign_id, p_variant_id, p_date, d, v,
        p_impressions, p_game_starts, p_game_completes, p_submits, p_emails,
        p_revenue,
        case when p_duration_bucket = 0 then 1 else 0 end,
        case when p_duration_bucket = 1 then 1 else 0 end,
        case when p_duration_bucket = 2 then 1 else 0 end,
        case when p_duration_bucket = 3 then 1 else 0 end,
        case when p_duration_bucket = 4 then 1 else 0 end,
        case when p_duration_bucket = 5 then 1 else 0 end,
        case when p_duration_bucket = 6 then 1 else 0 end,
        case when p_duration_bucket = 7 then 1 else 0 end,
        case when p_duration_bucket = 8 then 1 else 0 end,
        case when p_duration_bucket = 9 then 1 else 0 end,
        now()
      )
      on conflict (shop_id, variant_id, report_date, device, visitor_type)
      do update set
        impressions = daily_game_facts.impressions + excluded.impressions,
        game_starts = daily_game_facts.game_starts + excluded.game_starts,
        game_completes = daily_game_facts.game_completes + excluded.game_completes,
        submits = daily_game_facts.submits + excluded.submits,
        emails_captured = daily_game_facts.emails_captured + excluded.emails_captured,
        attributed_revenue = daily_game_facts.attributed_revenue + excluded.attributed_revenue,
        duration_b0 = daily_game_facts.duration_b0 + excluded.duration_b0,
        duration_b1 = daily_game_facts.duration_b1 + excluded.duration_b1,
        duration_b2 = daily_game_facts.duration_b2 + excluded.duration_b2,
        duration_b3 = daily_game_facts.duration_b3 + excluded.duration_b3,
        duration_b4 = daily_game_facts.duration_b4 + excluded.duration_b4,
        duration_b5 = daily_game_facts.duration_b5 + excluded.duration_b5,
        duration_b6 = daily_game_facts.duration_b6 + excluded.duration_b6,
        duration_b7 = daily_game_facts.duration_b7 + excluded.duration_b7,
        duration_b8 = daily_game_facts.duration_b8 + excluded.duration_b8,
        duration_b9 = daily_game_facts.duration_b9 + excluded.duration_b9,
        updated_at = now();
    end loop;
  end loop;
end;
$$;
