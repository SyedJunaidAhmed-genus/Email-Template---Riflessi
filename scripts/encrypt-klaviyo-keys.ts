/* eslint-env node */
/**
 * One-off: encrypt plaintext klaviyo_accounts.api_key_ciphertext rows.
 * Idempotent. Requires ENCRYPTION_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 *
 *   ENCRYPTION_KEY=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     npm run encrypt:klaviyo-keys
 */
import supabase from "../app/db.server.ts";
import { encryptSecret, isEncryptedSecret } from "../app/lib/crypto.server.ts";

const { data, error } = await supabase
  .from("klaviyo_accounts")
  .select("shop_id, api_key_ciphertext");

if (error) {
  throw new Error(`Failed to load klaviyo_accounts: ${error.message}`);
}

const rows = data ?? [];
let encrypted = 0;
let skipped = 0;

for (const row of rows) {
  const stored = String(row.api_key_ciphertext ?? "");
  if (!stored) {
    skipped += 1;
    continue;
  }
  if (isEncryptedSecret(stored)) {
    skipped += 1;
    continue;
  }
  const { error: updateError } = await supabase
    .from("klaviyo_accounts")
    .update({ api_key_ciphertext: encryptSecret(stored) })
    .eq("shop_id", row.shop_id);
  if (updateError) {
    throw new Error(`Failed to encrypt shop ${row.shop_id}: ${updateError.message}`);
  }
  encrypted += 1;
}

console.log(
  `klaviyo_accounts: encrypted ${encrypted} row(s), skipped ${skipped} already encrypted or empty`,
);
