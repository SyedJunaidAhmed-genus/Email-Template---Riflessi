-- A/B tests (SPEC 4.5).

create table if not exists ab_tests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  name text not null,
  metric text not null default 'submit_rate'
    check (metric in ('submit_rate','email_rate','sms_rate','revenue_per_visitor')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  outcome text not null default 'ongoing'
    check (outcome in ('ongoing','winner','inconclusive','stopped')),
  winner_variant_id uuid references variants(id) on delete set null,
  minimum_sample_per_variant integer not null default 1000,
  created_at timestamptz not null default now()
);
create index if not exists ab_tests_campaign_idx
  on ab_tests (shop_id, campaign_id, started_at desc);

alter table ab_tests enable row level security;
