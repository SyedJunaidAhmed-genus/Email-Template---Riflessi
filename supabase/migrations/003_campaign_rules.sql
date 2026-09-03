-- Triggers, targeting and frequency as typed campaign columns (SPEC 4.2).

alter table campaigns
  add column if not exists priority integer not null default 0,
  add column if not exists triggers jsonb not null default '[]'::jsonb,
  add column if not exists targeting jsonb not null default '{}'::jsonb,
  add column if not exists frequency jsonb not null default
    '{"reshowAfterCloseDays": 5, "suppressIfAnyPopupSeenDays": 1}'::jsonb,
  add column if not exists holdout_percent numeric(5,2) not null default 5.00
    check (holdout_percent >= 0 and holdout_percent <= 50),
  add column if not exists archived_at timestamptz;

create index if not exists campaigns_shop_priority_idx
  on campaigns (shop_id, priority desc, published_at desc)
  where status = 'published';
