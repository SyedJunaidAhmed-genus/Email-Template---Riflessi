-- Screenshot → step import cache, daily quota, and token spend (SPEC 17.5).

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
