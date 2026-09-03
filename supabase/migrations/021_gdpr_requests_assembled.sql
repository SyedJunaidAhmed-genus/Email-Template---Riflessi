-- Persist the assembled customers/data_request package so operators can fulfill
-- the 30-day DSAR window (SPEC 19.4).

alter table gdpr_requests
  add column if not exists customer_email text,
  add column if not exists assembled jsonb,
  add column if not exists status text not null default 'received',
  add column if not exists due_at timestamptz;

create index if not exists gdpr_requests_due_idx
  on gdpr_requests (due_at)
  where status = 'assembled';
