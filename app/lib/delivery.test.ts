/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAMPAIGNS_CACHE_TTL_MS,
  TtlCache,
  resolveAppVersion,
  resolveDelivery,
  shopMerchantPausePatch,
  shopOpsDisablePatch,
} from "./delivery.ts";

test("global disable wins over shop and merchant layers", () => {
  const decision = resolveDelivery({
    globalDisabled: true,
    shopDisabled: true,
    merchantPaused: true,
  });
  assert.deepEqual(decision, { enabled: false, reason: "ops_global" });
});

test("per-shop ops disable wins over merchant pause", () => {
  const decision = resolveDelivery({
    globalDisabled: false,
    shopDisabled: true,
    merchantPaused: true,
  });
  assert.deepEqual(decision, { enabled: false, reason: "ops_shop" });
});

test("merchant pause is the last layer that can disable", () => {
  const decision = resolveDelivery({
    globalDisabled: false,
    shopDisabled: false,
    merchantPaused: true,
  });
  assert.deepEqual(decision, { enabled: false, reason: "merchant_paused" });
});

test("all layers clear enables delivery", () => {
  const decision = resolveDelivery({
    globalDisabled: false,
    shopDisabled: false,
    merchantPaused: false,
  });
  assert.deepEqual(decision, { enabled: true, reason: null });
});

test("ops disable patch never writes merchant pause columns", () => {
  const patch = shopOpsDisablePatch({
    disabled: true,
    reason: "theme break",
    at: "2026-08-31T00:00:00.000Z",
  });
  assert.equal("popups_paused_by_merchant" in patch, false);
  assert.equal("popups_paused_at" in patch, false);
  assert.equal("popups_paused_by" in patch, false);
  assert.equal(patch.popups_disabled, true);
  assert.equal(patch.popups_disabled_reason, "theme break");
});

test("merchant pause patch never writes ops disable columns", () => {
  const patch = shopMerchantPausePatch({
    paused: true,
    by: "staff_1",
    at: "2026-08-31T00:00:00.000Z",
  });
  assert.equal("popups_disabled" in patch, false);
  assert.equal("popups_disabled_reason" in patch, false);
  assert.equal(patch.popups_paused_by_merchant, true);
  assert.equal(patch.popups_paused_by, "staff_1");
  assert.equal("status" in patch, false);
  assert.equal("campaigns" in patch, false);
});

test("campaigns cache returns the stored payload until TTL", () => {
  let now = 1_000;
  const cache = new TtlCache<string>(CAMPAIGNS_CACHE_TTL_MS, () => now);
  cache.set("shop-a", "payload-a");
  assert.equal(cache.get("shop-a"), "payload-a");
  now += CAMPAIGNS_CACHE_TTL_MS - 1;
  assert.equal(cache.get("shop-a"), "payload-a");
  now += 2;
  assert.equal(cache.get("shop-a"), undefined);
});

test("busting a shop key drops only that shop", () => {
  const cache = new TtlCache<string>(CAMPAIGNS_CACHE_TTL_MS, () => 1);
  cache.set("a", "A");
  cache.set("b", "B");
  cache.bust("a");
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.get("b"), "B");
});

test("bust with no key clears every shop immediately", () => {
  const cache = new TtlCache<string>(CAMPAIGNS_CACHE_TTL_MS, () => 1);
  cache.set("a", "A");
  cache.set("b", "B");
  cache.bust();
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.get("b"), undefined);
  assert.equal(cache.size(), 0);
});

test("shop pin wins over global pin, which wins over the current build", () => {
  assert.equal(
    resolveAppVersion({ shopPin: "shop-1", globalPin: "global-1", current: "dev" }),
    "shop-1",
  );
  assert.equal(
    resolveAppVersion({ shopPin: "  ", globalPin: "global-1", current: "dev" }),
    "global-1",
  );
  assert.equal(
    resolveAppVersion({ shopPin: null, globalPin: null, current: "dev" }),
    "dev",
  );
});
