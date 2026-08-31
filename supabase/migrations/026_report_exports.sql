-- Large report CSVs (SPEC 15.9). Dashboard requests never stream files over 5,000 rows.

create table if not exists report_exports (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  token text not null,
  kind text not null,
  filename text not null,
  csv_text text,
  emailed_to text,
  emailed_at timestamptz,
  status text not null default 'queued'
    check (status in ('queued', 'ready', 'error')),
  error text,
  created_at timestamptz not null default now(),
  unique (shop_id, token)
);
create index if not exists report_exports_shop_idx
  on report_exports (shop_id, created_at desc);

alter table report_exports enable row level security;
