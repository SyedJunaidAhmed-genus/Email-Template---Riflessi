-- Game report facts (SPEC 15.4). Grain is variant × day × device × visitor type.
-- Reports join variants.primary_game_id. They never parse documents or scan events.
-- Duration buckets are 2s wide through 32s so skill games (Sky Hopper 30s) are not capped.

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
  duration_counts integer[] not null default array_fill(0, ARRAY[16]),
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
  counts integer[];
begin
  counts := array_fill(0, ARRAY[16]);
  if p_duration_bucket >= 0 and p_duration_bucket <= 15 then
    counts[p_duration_bucket + 1] := 1;
  end if;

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
        attributed_revenue, duration_counts, updated_at
      )
      values (
        p_shop_id, p_campaign_id, p_variant_id, p_date, d, v,
        p_impressions, p_game_starts, p_game_completes, p_submits, p_emails,
        p_revenue, counts, now()
      )
      on conflict (shop_id, variant_id, report_date, device, visitor_type)
      do update set
        impressions = daily_game_facts.impressions + excluded.impressions,
        game_starts = daily_game_facts.game_starts + excluded.game_starts,
        game_completes = daily_game_facts.game_completes + excluded.game_completes,
        submits = daily_game_facts.submits + excluded.submits,
        emails_captured = daily_game_facts.emails_captured + excluded.emails_captured,
        attributed_revenue = daily_game_facts.attributed_revenue + excluded.attributed_revenue,
        duration_counts = ARRAY[
          coalesce(daily_game_facts.duration_counts[1], 0) + coalesce(excluded.duration_counts[1], 0),
          coalesce(daily_game_facts.duration_counts[2], 0) + coalesce(excluded.duration_counts[2], 0),
          coalesce(daily_game_facts.duration_counts[3], 0) + coalesce(excluded.duration_counts[3], 0),
          coalesce(daily_game_facts.duration_counts[4], 0) + coalesce(excluded.duration_counts[4], 0),
          coalesce(daily_game_facts.duration_counts[5], 0) + coalesce(excluded.duration_counts[5], 0),
          coalesce(daily_game_facts.duration_counts[6], 0) + coalesce(excluded.duration_counts[6], 0),
          coalesce(daily_game_facts.duration_counts[7], 0) + coalesce(excluded.duration_counts[7], 0),
          coalesce(daily_game_facts.duration_counts[8], 0) + coalesce(excluded.duration_counts[8], 0),
          coalesce(daily_game_facts.duration_counts[9], 0) + coalesce(excluded.duration_counts[9], 0),
          coalesce(daily_game_facts.duration_counts[10], 0) + coalesce(excluded.duration_counts[10], 0),
          coalesce(daily_game_facts.duration_counts[11], 0) + coalesce(excluded.duration_counts[11], 0),
          coalesce(daily_game_facts.duration_counts[12], 0) + coalesce(excluded.duration_counts[12], 0),
          coalesce(daily_game_facts.duration_counts[13], 0) + coalesce(excluded.duration_counts[13], 0),
          coalesce(daily_game_facts.duration_counts[14], 0) + coalesce(excluded.duration_counts[14], 0),
          coalesce(daily_game_facts.duration_counts[15], 0) + coalesce(excluded.duration_counts[15], 0),
          coalesce(daily_game_facts.duration_counts[16], 0) + coalesce(excluded.duration_counts[16], 0)
        ],
        updated_at = now();
    end loop;
  end loop;
end;
$$;
