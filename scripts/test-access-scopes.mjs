/**
 * SPEC 0.6: required Shopify scopes stay in lockstep.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import {
  REQUIRED_SCOPES,
  REQUIRED_SCOPES_CSV,
  missingAccessScopes,
} from "../app/lib/access-scopes.ts";

assert.deepEqual(missingAccessScopes("read_themes"), [
  "write_discounts",
  "read_discounts",
  "write_customers",
  "read_customers",
  "read_orders",
  "read_products",
  "write_app_proxy",
]);
assert.deepEqual(missingAccessScopes(REQUIRED_SCOPES_CSV), []);
assert.deepEqual(missingAccessScopes(null), [...REQUIRED_SCOPES]);
console.log("pass: missingAccessScopes");

const root = path.dirname(fileURLToPath(import.meta.url));
const toml = fs.readFileSync(path.join(root, "../shopify.app.toml"), "utf8");
assert.ok(
  toml.includes(`scopes = "${REQUIRED_SCOPES_CSV}"`),
  "shopify.app.toml scopes match REQUIRED_SCOPES",
);
const envExample = fs.readFileSync(path.join(root, "../.env.example"), "utf8");
assert.match(envExample, new RegExp(`^SCOPES=${REQUIRED_SCOPES_CSV}$`, "m"));
const requireShop = fs.readFileSync(
  path.join(root, "../app/lib/require-shop.server.ts"),
  "utf8",
);
assert.match(requireShop, /scopes\.request\(missing\)/);
const webhook = fs.readFileSync(
  path.join(root, "../app/routes/webhooks.app.scopes_update.tsx"),
  "utf8",
);
assert.match(webhook, /shopify_sessions/);
console.log("pass: toml, env.example, re-auth, and scopes_update webhook");
console.log("all access-scope checks passed");
