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
