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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists variants_campaign_idx
  on variants (shop_id, campaign_id, status);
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
