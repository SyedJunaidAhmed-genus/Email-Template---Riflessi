/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decideOpsAccess,
  isStaffEmail,
  looksLikeMerchantRequest,
  parseStaffAllowlist,
  passwordsMatch,
  readOpsPayload,
  signOpsPayload,
} from "./ops-auth.ts";
import { rejectMerchantWithoutOps, requireOpsSession } from "./ops-auth.server.ts";
import { requireOpsReason, shopDisabledTooLong, type OpsShopRow } from "./ops.ts";
import { shopMerchantPausePatch, shopOpsDisablePatch } from "./delivery.ts";

const OPS_PATHS = ["/ops", "/ops/global", "/ops/audit", "/ops/login", "/ops/logout"];

test("merchant Shopify session is 403 on every /ops path", () => {
  for (const path of OPS_PATHS) {
    const request = new Request(`https://app.example${path}`, {
      headers: { cookie: "shopify_app_session=merchant" },
    });
    try {
      rejectMerchantWithoutOps(request);
      assert.fail(`expected 403 for ${path}`);
    } catch (error) {
      assert.equal(error instanceof Response, true);
      assert.equal((error as Response).status, 403);
    }
    if (path === "/ops/login" || path === "/ops/logout") continue;
    try {
      requireOpsSession(request);
      assert.fail(`expected requireOpsSession 403 for ${path}`);
    } catch (error) {
      assert.equal(error instanceof Response, true);
      assert.equal((error as Response).status, 403);
    }
  }
});

test("ops session is allowed; Shopify-looking request without it is 403", () => {
  assert.equal(decideOpsAccess({ hasOpsSession: true, looksLikeMerchant: true }), "ok");
  assert.equal(decideOpsAccess({ hasOpsSession: false, looksLikeMerchant: true }), "forbidden");
  assert.equal(decideOpsAccess({ hasOpsSession: false, looksLikeMerchant: false }), "login");
});

test("embedded admin query and Shopify cookies look like merchant traffic", () => {
  const embedded = new Request("https://app.example/ops?shop=x.myshopify.com&host=abc");
  assert.equal(looksLikeMerchantRequest(embedded), true);
  const cookie = new Request("https://app.example/ops", {
    headers: { cookie: "shopify_app_session=secret" },
  });
  assert.equal(looksLikeMerchantRequest(cookie), true);
  const anonymous = new Request("https://app.example/ops");
  assert.equal(looksLikeMerchantRequest(anonymous), false);
});

test("staff allowlist is exact email match", () => {
  const allow = parseStaffAllowlist("Ada@Genus.dev, bob@genus.dev");
  assert.equal(isStaffEmail("ada@genus.dev", allow), true);
  assert.equal(isStaffEmail("eve@genus.dev", allow), false);
});

test("signed ops payload round-trips and rejects tampers", () => {
  const token = signOpsPayload("ada@genus.dev", "secret", 1_000);
  assert.deepEqual(readOpsPayload(token, "secret", 1_000), { email: "ada@genus.dev" });
  assert.equal(readOpsPayload(token, "other", 1_000), null);
  assert.equal(readOpsPayload(token.slice(0, -2) + "xx", "secret", 1_000), null);
  assert.equal(readOpsPayload(token, "secret", 1_000 + 8 * 24 * 60 * 60 * 1000), null);
});

test("passwordsMatch rejects empty expected secrets", () => {
  assert.equal(passwordsMatch("x", ""), false);
  assert.equal(passwordsMatch("same", "same"), true);
});

test("ops disable patch still never writes merchant pause columns", () => {
  const ops = shopOpsDisablePatch({ disabled: true, reason: "break", at: "t" });
  const merchant = shopMerchantPausePatch({ paused: true, by: "m", at: "t" });
  assert.equal("popups_paused_by_merchant" in ops, false);
  assert.equal("popups_disabled" in merchant, false);
});

test("disable and enable both reject a blank reason", () => {
  assert.equal(requireOpsReason(""), null);
  assert.equal(requireOpsReason("  "), null);
  assert.equal(requireOpsReason("incident closed"), "incident closed");
});

test("shops disabled more than 24 hours are flagged for a person", () => {
  const now = Date.parse("2026-08-31T12:00:00.000Z");
  const stale: OpsShopRow = {
    id: "s1",
    shop_domain: "a.myshopify.com",
    name: "A",
    popups_disabled: true,
    popups_disabled_reason: "incident",
    popups_disabled_at: "2026-08-29T11:00:00.000Z",
    pinned_app_version: null,
  };
  const fresh = { ...stale, popups_disabled_at: "2026-08-31T10:00:00.000Z" };
  assert.equal(shopDisabledTooLong(stale, now), true);
  assert.equal(shopDisabledTooLong(fresh, now), false);
  assert.equal(shopDisabledTooLong({ ...stale, popups_disabled: false }, now), false);
});
