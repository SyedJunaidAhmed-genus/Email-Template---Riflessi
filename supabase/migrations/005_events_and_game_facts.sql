-- Daily variant / step / answer / holdout facts. Never a row per event (SPEC 4.4).

create table if not exists daily_variant_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  report_date date not null,
  device text not null default 'all' check (device in ('all','mobile','desktop','tablet')),
  impressions integer not null default 0,
  opens integer not null default 0,
  closes integer not null default 0,
  game_starts integer not null default 0,
  game_completes integer not null default 0,
  step_advances integer not null default 0,
  submits integer not null default 0,
  emails_captured integer not null default 0,
  sms_captured integer not null default 0,
  codes_issued integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, variant_id, report_date, device)
);
create index if not exists daily_variant_facts_campaign_idx
  on daily_variant_facts (shop_id, campaign_id, report_date desc);

create table if not exists daily_step_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  step_id text not null,
  report_date date not null,
  views integer not null default 0,
  advances integer not null default 0,
  exits integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, variant_id, step_id, report_date)
);

create table if not exists answer_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  step_id text not null,
  answer_key text not null,
  report_date date not null,
  count integer not null default 0,
  submits integer not null default 0,
  primary key (shop_id, variant_id, step_id, answer_key, report_date)
);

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

alter table daily_variant_facts enable row level security;
alter table daily_step_facts enable row level security;
alter table answer_facts enable row level security;
alter table daily_holdout_facts enable row level security;
