-- Klaviyo OAuth tokens plus nullable API keys (SPEC 14.2 encryption still applies).

alter table klaviyo_accounts
  alter column api_key_ciphertext drop not null;

alter table klaviyo_accounts
  add column if not exists auth_type text not null default 'api_key',
  add column if not exists access_token_ciphertext text,
  add column if not exists refresh_token_ciphertext text,
  add column if not exists token_expires_at timestamptz;

alter table klaviyo_accounts
  drop constraint if exists klaviyo_accounts_auth_type_check;

alter table klaviyo_accounts
  add constraint klaviyo_accounts_auth_type_check
  check (auth_type in ('api_key', 'oauth'));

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

create index if not exists klaviyo_oauth_states_expires_at_idx
  on klaviyo_oauth_states (expires_at);

alter table klaviyo_oauth_states enable row level security;
