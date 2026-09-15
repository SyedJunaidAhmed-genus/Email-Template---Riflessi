-- Email Popup — multi-tenant Shopify popup / email capture schema
-- Run this in the Supabase SQL editor on a fresh project.
--
-- Scale rules:
-- - Every fact table is keyed by shop_id (tenant isolation + index prefix).
-- - Dashboard queries NEVER scan subscribers or raw events — they hit daily_campaign_facts.
-- - Impressions are incremented atomically via bump_campaign_facts(); we do not insert
--   a row per pageview (that table would be billions of rows).
-- - Klaviyo sync uses SKIP LOCKED so multiple workers can drain the queue safely.

create extension if not exists pgcrypto;
create extension if not exists citext;

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shopify OAuth sessions (App Store install for every merchant)
-- ---------------------------------------------------------------------------
create table if not exists shopify_sessions (
  id text primary key,
  shop text not null,
  state text not null,
  is_online boolean not null default false,
  scope text,
  expires timestamptz,
  access_token text not null default '',
  user_id bigint,
  first_name text,
  last_name text,
  email text,
  account_owner boolean default false,
  locale text,
  collaborator boolean default false,
  email_verified boolean default false,
  refresh_token text,
  refresh_token_expires timestamptz
);

create index if not exists shopify_sessions_shop_idx
  on shopify_sessions (shop);

-- ---------------------------------------------------------------------------
-- Shops
-- ---------------------------------------------------------------------------
create table if not exists shops (
  id uuid primary key default gen_random_uuid(),
  shop_domain text not null unique,
  shopify_shop_id text,
  name text,
  email text,
  currency_code text not null default 'USD',
  iana_timezone text not null default 'UTC',
  myshopify_domain text,
  plan_name text,
  billing_plan_name text,
  subscription_id text,
  uninstalled_at timestamptz,
  visitor_count_month integer not null default 0,
  bootstrap_status text not null default 'ready'
    check (bootstrap_status in ('pending', 'ready', 'error')),
  settings jsonb not null default jsonb_build_object(
    'double_opt_in', false,
    'show_on_mobile', true,
    'show_on_desktop', true
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger shops_updated_at
  before update on shops
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Platform template catalog (shop_id is null) + optional merchant copies
-- Gaming / quiz HTML will be pasted later; defaults live in config jsonb.
-- ---------------------------------------------------------------------------
create table if not exists templates (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) on delete cascade,
  slug text not null,
  name text not null,
  category text not null default 'email'
    check (category in ('email', 'sms', 'email_sms', 'gaming', 'quiz', 'exit', 'age')),
  description text,
  thumbnail_url text,
  is_published boolean not null default true,
  default_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug)
);

create index if not exists templates_category_idx
  on templates (category)
  where is_published = true and shop_id is null;

create trigger templates_updated_at
  before update on templates
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Campaigns (one published popup experience per row)
-- ---------------------------------------------------------------------------
create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  template_id uuid references templates(id) on delete set null,
  name text not null,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'paused')),
  config jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  paused_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists campaigns_shop_status_idx
  on campaigns (shop_id, status, updated_at desc);
create index if not exists campaigns_shop_published_idx
  on campaigns (shop_id, published_at desc)
  where status = 'published';

create trigger campaigns_updated_at
  before update on campaigns
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Subscribers — the high-volume table
-- Unique per shop+email so re-submits update rather than duplicate.
-- ---------------------------------------------------------------------------
create table if not exists subscribers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete set null,
  email citext,
  email_normalized text,
  phone text,
  phone_normalized text,
  first_name text,
  last_name text,
  source text not null default 'popup',
  page_url text,
  referrer text,
  user_agent text,
  country_code text,
  extra jsonb not null default '{}'::jsonb,
  email_consent boolean not null default true,
  sms_consent boolean not null default false,
  klaviyo_status text not null default 'pending'
    check (klaviyo_status in ('pending', 'syncing', 'synced', 'error', 'skipped', 'unsubscribed')),
  klaviyo_profile_id text,
  klaviyo_synced_at timestamptz,
  klaviyo_error text,
  shopify_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscribers_has_contact check (
    email_normalized is not null or phone_normalized is not null
  )
);

-- Hot path: lookup / dedupe on capture
create unique index if not exists subscribers_shop_email_uidx
  on subscribers (shop_id, email_normalized)
  where email_normalized is not null;
create unique index if not exists subscribers_shop_phone_uidx
  on subscribers (shop_id, phone_normalized)
  where phone_normalized is not null and email_normalized is null;

-- Merchant list + campaign drill-down
create index if not exists subscribers_shop_created_idx
  on subscribers (shop_id, created_at desc);
create index if not exists subscribers_shop_campaign_created_idx
  on subscribers (shop_id, campaign_id, created_at desc);

-- Klaviyo drain (partial — tiny compared to the full table)
create index if not exists subscribers_klaviyo_pending_idx
  on subscribers (shop_id, created_at)
  where klaviyo_status = 'pending';
create index if not exists subscribers_klaviyo_error_idx
  on subscribers (shop_id, created_at desc)
  where klaviyo_status = 'error';

-- GDPR redact by email across a shop
create index if not exists subscribers_shop_email_raw_idx
  on subscribers (shop_id, email);

create trigger subscribers_updated_at
  before update on subscribers
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Daily facts — dashboards / campaign cards never scan subscribers
-- ---------------------------------------------------------------------------
create table if not exists daily_campaign_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  report_date date not null,
  impressions integer not null default 0,
  unique_visitors integer not null default 0,
  form_opens integer not null default 0,
  submits integer not null default 0,
  emails_captured integer not null default 0,
  sms_captured integer not null default 0,
  closes integer not null default 0,
  attributed_revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, campaign_id, report_date)
);

create index if not exists daily_campaign_facts_shop_date_idx
  on daily_campaign_facts (shop_id, report_date desc);

create table if not exists daily_shop_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  report_date date not null,
  impressions integer not null default 0,
  unique_visitors integer not null default 0,
  submits integer not null default 0,
  emails_captured integer not null default 0,
  sms_captured integer not null default 0,
  attributed_revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, report_date)
);

-- Atomic increment used by storefront track + capture (no row-per-event).
create or replace function bump_campaign_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_date date,
  p_impressions integer default 0,
  p_unique_visitors integer default 0,
  p_form_opens integer default 0,
  p_submits integer default 0,
  p_emails integer default 0,
  p_sms integer default 0,
  p_closes integer default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_campaign_facts (
    shop_id, campaign_id, report_date,
    impressions, unique_visitors, form_opens, submits,
    emails_captured, sms_captured, closes, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_date,
    p_impressions, p_unique_visitors, p_form_opens, p_submits,
    p_emails, p_sms, p_closes, now()
  )
  on conflict (shop_id, campaign_id, report_date)
  do update set
    impressions = daily_campaign_facts.impressions + excluded.impressions,
    unique_visitors = daily_campaign_facts.unique_visitors + excluded.unique_visitors,
    form_opens = daily_campaign_facts.form_opens + excluded.form_opens,
    submits = daily_campaign_facts.submits + excluded.submits,
    emails_captured = daily_campaign_facts.emails_captured + excluded.emails_captured,
    sms_captured = daily_campaign_facts.sms_captured + excluded.sms_captured,
    closes = daily_campaign_facts.closes + excluded.closes,
    updated_at = now();

  insert into daily_shop_facts (
    shop_id, report_date,
    impressions, unique_visitors, submits, emails_captured, sms_captured, updated_at
  )
  values (
    p_shop_id, p_date,
    p_impressions, p_unique_visitors, p_submits, p_emails, p_sms, now()
  )
  on conflict (shop_id, report_date)
  do update set
    impressions = daily_shop_facts.impressions + excluded.impressions,
    unique_visitors = daily_shop_facts.unique_visitors + excluded.unique_visitors,
    submits = daily_shop_facts.submits + excluded.submits,
    emails_captured = daily_shop_facts.emails_captured + excluded.emails_captured,
    sms_captured = daily_shop_facts.sms_captured + excluded.sms_captured,
    updated_at = now();
end;
$$;

-- Attributed revenue rollup. Dashboards read this, never attributed_orders (SPEC 15.10).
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

-- ---------------------------------------------------------------------------
-- Klaviyo
-- ---------------------------------------------------------------------------
create table if not exists klaviyo_accounts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade unique,
  api_key_ciphertext text,
  auth_type text not null default 'api_key'
    check (auth_type in ('api_key', 'oauth')),
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  token_expires_at timestamptz,
  list_id text,
  list_name text,
  account_name text,
  last_sync_at timestamptz,
  last_error text,
  is_active boolean not null default true,
  email_list_id text,
  email_list_name text,
  sms_list_id text,
  sms_list_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger klaviyo_accounts_updated_at
  before update on klaviyo_accounts
  for each row execute function set_updated_at();

create table if not exists klaviyo_oauth_states (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  shop_domain text not null,
  state text not null unique,
  code_verifier_ciphertext text not null,
  embed_query text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists sync_jobs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  shop_domain text not null,
  type text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'error')),
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  max_attempts integer not null default 8,
  run_after timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists sync_jobs_claim_idx
  on sync_jobs (status, run_after, created_at)
  where status in ('queued', 'error');
create index if not exists sync_jobs_shop_idx
  on sync_jobs (shop_id, created_at desc);

create or replace function claim_sync_jobs(max_n integer default 5, p_shop_id uuid default null)
returns setof sync_jobs
language plpgsql
as $$
begin
  return query
  with picked as (
    select j.id
    from sync_jobs j
    where j.status in ('queued', 'error')
      and j.attempts < j.max_attempts
      and j.run_after <= now()
      and (p_shop_id is null or j.shop_id = p_shop_id)
    order by j.run_after, j.created_at
    for update skip locked
    limit max_n
  )
  update sync_jobs j
  set status = 'running',
      started_at = now(),
      attempts = j.attempts + 1
  from picked
  where j.id = picked.id
  returning j.*;
end;
$$;

-- Claim a batch of pending Klaviyo subscribers for one shop.
create or replace function claim_klaviyo_subscribers(p_shop_id uuid, max_n integer default 100)
returns setof subscribers
language plpgsql
as $$
begin
  return query
  with picked as (
    select s.id
    from subscribers s
    where s.shop_id = p_shop_id
      and s.klaviyo_status = 'pending'
    order by s.created_at
    for update skip locked
    limit max_n
  )
  update subscribers s
  set klaviyo_status = 'syncing',
      updated_at = now()
  from picked
  where s.id = picked.id
  returning s.*;
end;
$$;

-- ---------------------------------------------------------------------------
-- Billing + webhook idempotency
-- ---------------------------------------------------------------------------
create table if not exists billing_history (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  subscription_id text,
  plan_name text,
  status text not null,
  price numeric(19, 4),
  currency text,
  interval text,
  event_source text not null default 'webhook',
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists billing_history_shop_idx
  on billing_history (shop_id, created_at desc);

create table if not exists webhook_events (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) on delete cascade,
  shop_domain text not null,
  topic text not null,
  shopify_webhook_id text not null unique,
  payload jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists webhook_events_shop_topic_idx
  on webhook_events (shop_domain, topic, created_at desc);

create table if not exists gdpr_requests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) on delete cascade,
  shop_domain text not null,
  topic text not null,
  payload jsonb,
  customer_email text,
  assembled jsonb,
  status text not null default 'received',
  due_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists gdpr_requests_shop_idx
  on gdpr_requests (shop_domain, created_at desc);
create index if not exists gdpr_requests_due_idx
  on gdpr_requests (due_at)
  where status = 'assembled';

-- ---------------------------------------------------------------------------
-- Seed platform templates (gaming HTML will be pasted later)
-- ---------------------------------------------------------------------------
insert into templates (slug, name, category, description, default_config)
values
  (
    'classic-email',
    'Classic email popup',
    'email',
    'High-converting email capture with headline, offer, and one field.',
    '{
      "headline": "Get 10% off your first order",
      "subheadline": "Join the list for new drops and exclusive offers.",
      "buttonText": "Unlock my discount",
      "successMessage": "You are in. Check your inbox for the code.",
      "collectEmail": true,
      "collectSms": false,
      "discountCode": "",
      "trigger": { "type": "delay", "delayMs": 4000, "scrollPercent": 40 },
      "frequencyDays": 7,
      "design": {
        "background": "#ffffff",
        "text": "#111111",
        "accent": "#111111",
        "overlay": "rgba(0,0,0,0.45)"
      }
    }'::jsonb
  ),
  (
    'email-sms',
    'Email + SMS',
    'email_sms',
    'Capture email and SMS in one step for Klaviyo flows.',
    '{
      "headline": "VIP access by text + email",
      "subheadline": "Be first to restocks. Unsubscribe anytime.",
      "buttonText": "Get VIP access",
      "successMessage": "Welcome to the list.",
      "collectEmail": true,
      "collectSms": true,
      "discountCode": "",
      "trigger": { "type": "delay", "delayMs": 5000, "scrollPercent": 40 },
      "frequencyDays": 14,
      "design": {
        "background": "#0f0f0f",
        "text": "#ffffff",
        "accent": "#ff4d4f",
        "overlay": "rgba(0,0,0,0.55)"
      }
    }'::jsonb
  ),
  (
    'exit-intent',
    'Exit intent offer',
    'exit',
    'Show a last-chance offer when the visitor is about to leave.',
    '{
      "headline": "Wait — take 15% off",
      "subheadline": "Leave your email and we will send the code instantly.",
      "buttonText": "Send me 15% off",
      "successMessage": "Code sent. Use it at checkout.",
      "collectEmail": true,
      "collectSms": false,
      "discountCode": "",
      "trigger": { "type": "exit", "delayMs": 0, "scrollPercent": 0 },
      "frequencyDays": 7,
      "design": {
        "background": "#fff8f0",
        "text": "#1a1a1a",
        "accent": "#c2410c",
        "overlay": "rgba(0,0,0,0.5)"
      }
    }'::jsonb
  ),
  (
    'gaming-placeholder',
    'Gaming / spin (coming soon)',
    'gaming',
    'Placeholder. Paste your gaming template HTML later — config is ready.',
    '{
      "headline": "Spin to win",
      "subheadline": "Enter your email to spin. Gaming template HTML will be added next.",
      "buttonText": "Spin",
      "successMessage": "You are entered. Watch your inbox.",
      "collectEmail": true,
      "collectSms": false,
      "discountCode": "",
      "trigger": { "type": "delay", "delayMs": 2500, "scrollPercent": 0 },
      "frequencyDays": 3,
      "design": {
        "background": "#111827",
        "text": "#f9fafb",
        "accent": "#f59e0b",
        "overlay": "rgba(0,0,0,0.6)"
      }
    }'::jsonb
  )
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- RLS: service role (app backend) bypasses RLS. Anon has no policies = no access.
-- Kill switch / delivery gate (SPEC 4.8 / 6.10)
-- ---------------------------------------------------------------------------
create table if not exists kill_switch (
  id boolean primary key default true check (id),
  global_disabled boolean not null default false,
  reason text,
  pinned_app_version text,
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into kill_switch (id) values (true) on conflict do nothing;

alter table shops
  add column if not exists popups_disabled boolean not null default false,
  add column if not exists popups_disabled_reason text,
  add column if not exists popups_disabled_at timestamptz,
  add column if not exists pinned_app_version text,
  add column if not exists popups_paused_by_merchant boolean not null default false,
  add column if not exists popups_paused_at timestamptz,
  add column if not exists popups_paused_by text;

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

alter table shopify_sessions enable row level security;
alter table shops enable row level security;
alter table kill_switch enable row level security;
alter table ops_audit enable row level security;
alter table templates enable row level security;
alter table campaigns enable row level security;
alter table subscribers enable row level security;
alter table daily_campaign_facts enable row level security;
alter table daily_shop_facts enable row level security;
alter table klaviyo_accounts enable row level security;
alter table klaviyo_oauth_states enable row level security;
alter table sync_jobs enable row level security;
alter table billing_history enable row level security;
alter table webhook_events enable row level security;
alter table gdpr_requests enable row level security;

-- Holdout facts (SPEC 0.10)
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
create or replace function bump_holdout_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_date date,
  p_holdout_sessions integer default 0,
  p_exposed_sessions integer default 0,
  p_holdout_orders integer default 0,
  p_exposed_orders integer default 0,
  p_holdout_revenue numeric default 0,
  p_exposed_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_holdout_facts (
    shop_id, campaign_id, report_date,
    holdout_sessions, exposed_sessions,
    holdout_orders, exposed_orders,
    holdout_revenue, exposed_revenue, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_date,
    p_holdout_sessions, p_exposed_sessions,
    p_holdout_orders, p_exposed_orders,
    p_holdout_revenue, p_exposed_revenue, now()
  )
  on conflict (shop_id, campaign_id, report_date)
  do update set
    holdout_sessions = daily_holdout_facts.holdout_sessions + excluded.holdout_sessions,
    exposed_sessions = daily_holdout_facts.exposed_sessions + excluded.exposed_sessions,
    holdout_orders = daily_holdout_facts.holdout_orders + excluded.holdout_orders,
    exposed_orders = daily_holdout_facts.exposed_orders + excluded.exposed_orders,
    holdout_revenue = daily_holdout_facts.holdout_revenue + excluded.holdout_revenue,
    exposed_revenue = daily_holdout_facts.exposed_revenue + excluded.exposed_revenue,
    updated_at = now();
end;
$$;
alter table daily_holdout_facts enable row level security;

-- SPEC 4.1–4.9 additions (migrations 002–009)
-- ---------------------------------------------------------------------------
-- Shop-level design tokens and campaign variants (SPEC 4.1).
-- Retain at most 50 revisions per variant; prune on write.

create table if not exists shop_themes (
  shop_id uuid primary key references shops(id) on delete cascade,
  tokens jsonb not null default '{}'::jsonb,
  imported_from_storefront_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger shop_themes_updated_at before update on shop_themes
  for each row execute function set_updated_at();

create table if not exists variants (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  name text not null,
  document jsonb not null default '{}'::jsonb,
  traffic_weight integer not null default 100
    check (traffic_weight between 0 and 100),
  status text not null default 'active'
    check (status in ('active', 'paused', 'archived')),
  is_control boolean not null default false,
  primary_game_id text,
  funnel_steps jsonb not null default '[]'::jsonb,
  answer_questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists variants_campaign_idx
  on variants (shop_id, campaign_id, status);
create index if not exists variants_primary_game_idx
  on variants (shop_id, primary_game_id)
  where primary_game_id is not null;
create trigger variants_updated_at before update on variants
  for each row execute function set_updated_at();

create table if not exists variant_revisions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  document jsonb not null,
  label text,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists variant_revisions_variant_idx
  on variant_revisions (variant_id, created_at desc);

create or replace function prune_variant_revisions()
returns trigger
language plpgsql
as $$
begin
  delete from variant_revisions
  where id in (
    select id from variant_revisions
    where variant_id = new.variant_id
    order by created_at desc
    offset 50
  );
  return new;
end;
$$;

drop trigger if exists variant_revisions_prune on variant_revisions;
create trigger variant_revisions_prune
  after insert on variant_revisions
  for each row execute function prune_variant_revisions();

alter table shop_themes enable row level security;
alter table variants enable row level security;
alter table variant_revisions enable row level security;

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

-- Rewards and issued discount codes (SPEC 4.3).

create table if not exists rewards (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null,
  kind text not null
    check (kind in ('percentage', 'fixed_amount', 'free_shipping', 'message_only')),
  value numeric(12,2),
  currency_code text,
  code_mode text not null default 'unique'
    check (code_mode in ('unique', 'shared')),
  shared_code text,
  code_prefix text not null default 'WELCOME',
  minimum_subtotal numeric(12,2),
  applies_to jsonb not null default '{"scope":"all"}'::jsonb,
  expires_after_hours integer,
  usage_limit integer default 1,
  combines_with jsonb not null default
    '{"orderDiscounts":false,"productDiscounts":false,"shippingDiscounts":true}'::jsonb,
  shopify_price_rule_id text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rewards_shop_idx on rewards (shop_id, is_active);
create trigger rewards_updated_at before update on rewards
  for each row execute function set_updated_at();

create table if not exists issued_codes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  reward_id uuid not null references rewards(id) on delete cascade,
  subscriber_id uuid references subscribers(id) on delete set null,
  campaign_id uuid references campaigns(id) on delete set null,
  variant_id uuid references variants(id) on delete set null,
  code text not null,
  shopify_discount_id text,
  issued_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_order_id text,
  redeemed_order_total numeric(14,2),
  expires_at timestamptz,
  cleaned_at timestamptz
);
create unique index if not exists issued_codes_shop_code_uidx
  on issued_codes (shop_id, code);
create index if not exists issued_codes_subscriber_idx
  on issued_codes (shop_id, subscriber_id);
create index if not exists issued_codes_unredeemed_idx
  on issued_codes (shop_id, issued_at desc) where redeemed_at is null;
create index if not exists issued_codes_cleanup_idx
  on issued_codes (shop_id, expires_at)
  where redeemed_at is null and cleaned_at is null and shopify_discount_id is not null;

alter table rewards enable row level security;
alter table issued_codes enable row level security;

create or replace function claim_pool_code(
  p_shop_id uuid,
  p_reward_id uuid,
  p_subscriber_id uuid,
  p_campaign_id uuid default null
)
returns issued_codes
language plpgsql
as $$
declare
  claimed issued_codes;
begin
  select *
    into claimed
    from issued_codes
   where shop_id = p_shop_id
     and reward_id = p_reward_id
     and subscriber_id is null
   order by issued_at
     for update skip locked
   limit 1;

  if not found then
    return null;
  end if;

  update issued_codes
     set subscriber_id = p_subscriber_id,
         campaign_id = coalesce(p_campaign_id, campaign_id)
   where id = claimed.id
   returning * into claimed;

  return claimed;
end;
$$;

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
  device text not null default 'all' check (device in ('all','mobile','desktop','tablet')),
  visitor_type text not null default 'all' check (visitor_type in ('all','new','returning')),
  views integer not null default 0,
  advances integer not null default 0,
  exits integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, variant_id, step_id, report_date, device, visitor_type)
);

create table if not exists answer_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  step_id text not null,
  answer_key text not null,
  report_date date not null,
  question_key text not null default '',
  count integer not null default 0,
  submits integer not null default 0,
  attributed_revenue numeric(14,2) not null default 0,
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
  variant_snapshot jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ab_tests_campaign_idx
  on ab_tests (shop_id, campaign_id, started_at desc);

alter table ab_tests enable row level security;

-- Screenshot import cache and daily quota (SPEC 17.5).

create table if not exists screenshot_imports (
  shop_id uuid not null references shops(id) on delete cascade,
  image_hash text not null,
  storage_path text not null,
  content jsonb not null,
  tokens integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (shop_id, image_hash)
);

create table if not exists screenshot_import_usage (
  shop_id uuid not null references shops(id) on delete cascade,
  used_on date not null,
  generations integer not null default 0,
  tokens integer not null default 0,
  primary key (shop_id, used_on)
);

alter table screenshot_imports enable row level security;
alter table screenshot_import_usage enable row level security;

-- Orders attributed to a signup or a code (SPEC 4.6).

create table if not exists attributed_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  shopify_order_id text not null,
  subscriber_id uuid references subscribers(id) on delete set null,
  campaign_id uuid references campaigns(id) on delete set null,
  variant_id uuid references variants(id) on delete set null,
  issued_code_id uuid references issued_codes(id) on delete set null,
  attribution_type text not null
    check (attribution_type in ('code', 'signup_window', 'holdout_control')),
  order_total numeric(14,2) not null default 0,
  currency_code text,
  ordered_at timestamptz not null,
  created_at timestamptz not null default now()
);
create unique index if not exists attributed_orders_shop_order_uidx
  on attributed_orders (shop_id, shopify_order_id);
create index if not exists attributed_orders_campaign_idx
  on attributed_orders (shop_id, campaign_id, ordered_at desc);

alter table attributed_orders enable row level security;

-- Subscriber fields for variants, quiz answers, consent evidence, Shopify tags (SPEC 4.7).
-- consent_snapshot is append-only in application code. Never rewrite it.

alter table subscribers
  add column if not exists variant_id uuid references variants(id) on delete set null,
  add column if not exists answers jsonb not null default '{}'::jsonb,
  add column if not exists game_played text,
  add column if not exists device text,
  add column if not exists utm jsonb not null default '{}'::jsonb,
  add column if not exists consent_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists shopify_tag_status text not null default 'pending'
    check (shopify_tag_status in ('pending','synced','error','skipped'));

create index if not exists subscribers_shop_variant_idx
  on subscribers (shop_id, variant_id, created_at desc);
create index if not exists subscribers_game_idx
  on subscribers (shop_id, game_played, created_at desc)
  where game_played is not null;

-- bump_variant_facts: concurrent-safe increment of daily_variant_facts (SPEC 4.9).
-- Upserts the device-specific row and the device = 'all' row separately.
-- File is 009 because task 0.2 is migrations 002–009 plus this function.
-- Kill-switch migration 010 is a later task.

create or replace function bump_variant_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_variant_id uuid,
  p_date date,
  p_device text default 'all',
  p_impressions integer default 0,
  p_opens integer default 0,
  p_closes integer default 0,
  p_game_starts integer default 0,
  p_game_completes integer default 0,
  p_step_advances integer default 0,
  p_submits integer default 0,
  p_emails integer default 0,
  p_sms integer default 0,
  p_codes integer default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_variant_facts (
    shop_id, campaign_id, variant_id, report_date, device,
    impressions, opens, closes, game_starts, game_completes, step_advances,
    submits, emails_captured, sms_captured, codes_issued, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_variant_id, p_date, p_device,
    p_impressions, p_opens, p_closes, p_game_starts, p_game_completes, p_step_advances,
    p_submits, p_emails, p_sms, p_codes, now()
  )
  on conflict (shop_id, variant_id, report_date, device)
  do update set
    impressions = daily_variant_facts.impressions + excluded.impressions,
    opens = daily_variant_facts.opens + excluded.opens,
    closes = daily_variant_facts.closes + excluded.closes,
    game_starts = daily_variant_facts.game_starts + excluded.game_starts,
    game_completes = daily_variant_facts.game_completes + excluded.game_completes,
    step_advances = daily_variant_facts.step_advances + excluded.step_advances,
    submits = daily_variant_facts.submits + excluded.submits,
    emails_captured = daily_variant_facts.emails_captured + excluded.emails_captured,
    sms_captured = daily_variant_facts.sms_captured + excluded.sms_captured,
    codes_issued = daily_variant_facts.codes_issued + excluded.codes_issued,
    updated_at = now();

  if p_device is distinct from 'all' then
    insert into daily_variant_facts (
      shop_id, campaign_id, variant_id, report_date, device,
      impressions, opens, closes, game_starts, game_completes, step_advances,
      submits, emails_captured, sms_captured, codes_issued, updated_at
    )
    values (
      p_shop_id, p_campaign_id, p_variant_id, p_date, 'all',
      p_impressions, p_opens, p_closes, p_game_starts, p_game_completes, p_step_advances,
      p_submits, p_emails, p_sms, p_codes, now()
    )
    on conflict (shop_id, variant_id, report_date, device)
    do update set
      impressions = daily_variant_facts.impressions + excluded.impressions,
      opens = daily_variant_facts.opens + excluded.opens,
      closes = daily_variant_facts.closes + excluded.closes,
      game_starts = daily_variant_facts.game_starts + excluded.game_starts,
      game_completes = daily_variant_facts.game_completes + excluded.game_completes,
      step_advances = daily_variant_facts.step_advances + excluded.step_advances,
      submits = daily_variant_facts.submits + excluded.submits,
      emails_captured = daily_variant_facts.emails_captured + excluded.emails_captured,
      sms_captured = daily_variant_facts.sms_captured + excluded.sms_captured,
      codes_issued = daily_variant_facts.codes_issued + excluded.codes_issued,
      updated_at = now();
  end if;
end;
$$;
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
-- Attribution reports (SPEC 15.6 / 15.10). Dashboards read these tables,
-- never subscribers or attributed_orders. refresh_attribution_reports is the nightly rebuild.

create table if not exists daily_shop_order_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  report_date date not null,
  orders integer not null default 0,
  revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, report_date)
);

alter table daily_shop_order_facts enable row level security;

create or replace function bump_shop_order_facts(
  p_shop_id uuid,
  p_date date,
  p_orders integer default 0,
  p_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_shop_order_facts (shop_id, report_date, orders, revenue, updated_at)
  values (p_shop_id, p_date, p_orders, p_revenue, now())
  on conflict (shop_id, report_date)
  do update set
    orders = daily_shop_order_facts.orders + excluded.orders,
    revenue = daily_shop_order_facts.revenue + excluded.revenue,
    updated_at = now();
end;
$$;

create table if not exists report_attributed_orders (
  shop_id uuid not null references shops(id) on delete cascade,
  shopify_order_id text not null,
  ordered_at timestamptz not null,
  order_total numeric(14,2) not null default 0,
  currency_code text,
  subscriber_email text,
  campaign_id uuid,
  campaign_name text not null default '',
  variant_id uuid,
  variant_name text not null default '',
  game_id text not null default '',
  code_used text not null default '',
  attribution_type text not null
    check (attribution_type in ('code', 'signup_window')),
  primary key (shop_id, shopify_order_id)
);
create index if not exists report_attributed_orders_ordered_idx
  on report_attributed_orders (shop_id, ordered_at desc);
create index if not exists report_attributed_orders_campaign_idx
  on report_attributed_orders (shop_id, campaign_id, ordered_at desc);

alter table report_attributed_orders enable row level security;

create table if not exists report_ltv_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  capture_month date not null,
  campaign_id uuid not null,
  campaign_name text not null default '',
  game_id text not null default '',
  subscribers integer not null default 0,
  orders integer not null default 0,
  revenue numeric(14,2) not null default 0,
  primary key (shop_id, capture_month, campaign_id, game_id)
);
create index if not exists report_ltv_facts_month_idx
  on report_ltv_facts (shop_id, capture_month desc);

alter table report_ltv_facts enable row level security;

create table if not exists daily_code_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  reward_id uuid not null references rewards(id) on delete cascade,
  report_date date not null,
  issued integer not null default 0,
  redeemed integer not null default 0,
  revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, reward_id, report_date)
);

alter table daily_code_facts enable row level security;

create or replace function refresh_attribution_reports(p_shop_id uuid)
returns void
language plpgsql
as $$
declare
  unknown_campaign uuid := '00000000-0000-0000-0000-000000000000';
begin
  delete from report_attributed_orders where shop_id = p_shop_id;
  insert into report_attributed_orders (
    shop_id, shopify_order_id, ordered_at, order_total, currency_code,
    subscriber_email, campaign_id, campaign_name, variant_id, variant_name,
    game_id, code_used, attribution_type
  )
  select
    ao.shop_id,
    ao.shopify_order_id,
    ao.ordered_at,
    ao.order_total,
    ao.currency_code,
    coalesce(s.email::text, ''),
    ao.campaign_id,
    coalesce(c.name, ''),
    ao.variant_id,
    coalesce(v.name, ''),
    coalesce(nullif(s.game_played, ''), v.primary_game_id, ''),
    coalesce(ic.code, ''),
    ao.attribution_type
  from attributed_orders ao
  left join subscribers s on s.id = ao.subscriber_id
  left join campaigns c on c.id = ao.campaign_id
  left join variants v on v.id = ao.variant_id
  left join issued_codes ic on ic.id = ao.issued_code_id
  where ao.shop_id = p_shop_id
    and ao.attribution_type in ('code', 'signup_window');

  delete from report_ltv_facts where shop_id = p_shop_id;
  insert into report_ltv_facts (
    shop_id, capture_month, campaign_id, campaign_name, game_id,
    subscribers, orders, revenue
  )
  select
    ao.shop_id,
    date_trunc('month', s.created_at)::date,
    coalesce(ao.campaign_id, unknown_campaign),
    coalesce(c.name, ''),
    coalesce(nullif(s.game_played, ''), v.primary_game_id, ''),
    count(distinct ao.subscriber_id)::integer,
    count(*)::integer,
    coalesce(sum(ao.order_total), 0)
  from attributed_orders ao
  join subscribers s on s.id = ao.subscriber_id
  left join campaigns c on c.id = ao.campaign_id
  left join variants v on v.id = ao.variant_id
  where ao.shop_id = p_shop_id
    and ao.attribution_type in ('code', 'signup_window')
  group by 1, 2, 3, 4, 5;

  delete from daily_code_facts where shop_id = p_shop_id;
  insert into daily_code_facts (
    shop_id, reward_id, report_date, issued, redeemed, revenue, updated_at
  )
  select
    days.shop_id,
    days.reward_id,
    days.report_date,
    coalesce(iss.issued, 0),
    coalesce(red.redeemed, 0),
    coalesce(red.revenue, 0),
    now()
  from (
    select shop_id, reward_id, (issued_at at time zone 'utc')::date as report_date
      from issued_codes
      where shop_id = p_shop_id and subscriber_id is not null
    union
    select shop_id, reward_id, (redeemed_at at time zone 'utc')::date
      from issued_codes
      where shop_id = p_shop_id and redeemed_at is not null
  ) days
  left join (
    select shop_id, reward_id, (issued_at at time zone 'utc')::date as report_date,
           count(*)::integer as issued
      from issued_codes
      where shop_id = p_shop_id and subscriber_id is not null
      group by 1, 2, 3
  ) iss using (shop_id, reward_id, report_date)
  left join (
    select shop_id, reward_id, (redeemed_at at time zone 'utc')::date as report_date,
           count(*)::integer as redeemed,
           coalesce(sum(redeemed_order_total), 0) as revenue
      from issued_codes
      where shop_id = p_shop_id and redeemed_at is not null
      group by 1, 2, 3
  ) red using (shop_id, reward_id, report_date);
end;
$$;

create or replace function bump_answer_facts(
  p_shop_id uuid,
  p_variant_id uuid,
  p_step_id text,
  p_answer_key text,
  p_date date,
  p_question_key text default '',
  p_count integer default 0,
  p_submits integer default 0,
  p_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into answer_facts (
    shop_id, variant_id, step_id, answer_key, report_date, question_key,
    count, submits, attributed_revenue
  )
  values (
    p_shop_id, p_variant_id, p_step_id, p_answer_key, p_date, p_question_key,
    p_count, p_submits, p_revenue
  )
  on conflict (shop_id, variant_id, step_id, answer_key, report_date)
  do update set
    question_key = case
      when excluded.question_key <> '' then excluded.question_key
      else answer_facts.question_key
    end,
    count = answer_facts.count + excluded.count,
    submits = answer_facts.submits + excluded.submits,
    attributed_revenue = answer_facts.attributed_revenue + excluded.attributed_revenue;
end;
$$;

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
