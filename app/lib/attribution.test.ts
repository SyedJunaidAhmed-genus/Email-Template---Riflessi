/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseAttribution,
  parseOrderDiscountCodes,
  parseOrderEmail,
  parseShopifyOrderId,
  shouldReplaceAttribution,
} from "./attribution.ts";

test("discount codes are collected from REST order payloads", () => {
  assert.deepEqual(
    parseOrderDiscountCodes({
      discount_codes: [{ code: "welcome-aaaa" }],
      discount_applications: [{ code: "SAVE10" }],
    }),
    ["WELCOME-AAAA", "SAVE10"],
  );
});

test("waterfall prefers a used code, then 30-day signup, then holdout", () => {
  const code = chooseAttribution({
    issuedCode: { id: "ic", campaignId: "c1", subscriberId: "s1", variantId: "v1" },
    subscriber: { id: "s1", campaignId: "c1", variantId: "v1", createdAt: new Date().toISOString() },
    holdout: { campaignId: "c1" },
  });
  assert.equal(code?.type, "code");

  const signup = chooseAttribution({
    subscriber: { id: "s1", campaignId: "c1", variantId: "v1", createdAt: new Date().toISOString() },
    holdout: { campaignId: "c9" },
  });
  assert.equal(signup?.type, "signup_window");

  const stale = chooseAttribution({
    subscriber: {
      id: "s1",
      campaignId: "c1",
      variantId: "v1",
      createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(),
    },
    holdout: { campaignId: "c9" },
  });
  assert.equal(stale?.type, "holdout_control");
  assert.equal(stale?.campaignId, "c9");
});

test("a later code attribution can replace a weaker write", () => {
  assert.equal(shouldReplaceAttribution("signup_window", "code"), true);
  assert.equal(shouldReplaceAttribution("code", "signup_window"), false);
  assert.equal(parseOrderEmail({ contact_email: "A@B.com" }), "a@b.com");
  assert.equal(parseShopifyOrderId({ id: 11 }), "gid://shopify/Order/11");
});
