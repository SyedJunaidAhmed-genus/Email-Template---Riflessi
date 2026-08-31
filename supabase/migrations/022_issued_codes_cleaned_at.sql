-- Keep issued_codes as attribution history. Nightly cleanup only deletes the
-- Shopify discount object and marks the row (SPEC 13.5).

alter table issued_codes
  add column if not exists cleaned_at timestamptz;

create index if not exists issued_codes_cleanup_idx
  on issued_codes (shop_id, expires_at)
  where redeemed_at is null and cleaned_at is null and shopify_discount_id is not null;
