-- Operator delivery gate (SPEC 4.8 / 6.10).
-- Single-row global switch
create table if not exists kill_switch (
  id boolean primary key default true check (id),
  global_disabled boolean not null default false,
  reason text,
  pinned_app_version text,
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into kill_switch (id) values (true) on conflict do nothing;

-- Layer 2 — per-shop override. These columns are OURS.
-- No merchant-facing route may write them. Enforce in code review and in tests.
alter table shops
  add column if not exists popups_disabled boolean not null default false,
  add column if not exists popups_disabled_reason text,
  add column if not exists popups_disabled_at timestamptz,
  add column if not exists pinned_app_version text;

-- Layer 3 — the merchant's own master pause. THEIRS.
-- The /ops surface must never write these columns.
alter table shops
  add column if not exists popups_paused_by_merchant boolean not null default false,
  add column if not exists popups_paused_at timestamptz,
  add column if not exists popups_paused_by text;

-- Append-only audit of every operator action
create table if not exists ops_audit (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action text not null,
  shop_id uuid references shops(id) on delete set null,
  reason text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ops_audit_created_idx on ops_audit (created_at desc);
create index if not exists ops_audit_shop_idx on ops_audit (shop_id, created_at desc);

alter table kill_switch enable row level security;
alter table ops_audit enable row level security;
