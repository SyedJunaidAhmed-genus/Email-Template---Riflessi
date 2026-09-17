/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALL_PLANS,
  PLAN_FEATURES,
  PLAN_PRICE_DISCOUNT,
  UNIQUE_VISITORS_EVENT,
  USAGE_CAP_USD,
  USAGE_PLAN,
  USAGE_PLAN_HANDLE,
  VOLUME_TIERS,
  discountedMonthlyPrice,
  isUsagePlanHandle,
  priceForMonthlyVisitors,
  pricingPlansUrl,
  volumeTierId,
} from "../constants/billing.ts";
import { isShopifyTestCharge } from "../lib/billing-is-test.ts";

test("usage billing is one plan with visitor bands at 20% off list prices", () => {
  assert.equal(USAGE_PLAN, "Email Popup");
  assert.equal(USAGE_PLAN_HANDLE, "email-popup");
  assert.equal(UNIQUE_VISITORS_EVENT, "unique_visitors");
  assert.equal(isUsagePlanHandle("email-popup"), true);
  assert.equal(isUsagePlanHandle("unique-visitors"), false);
  assert.equal(isUsagePlanHandle(null), false);
  assert.equal(
    pricingPlansUrl("genus-nu8bioiy.myshopify.com", "email-popup-13"),
    "https://admin.shopify.com/store/genus-nu8bioiy/charges/email-popup-13/pricing_plans",
  );
  assert.deepEqual([...ALL_PLANS], [USAGE_PLAN]);
  assert.equal(PLAN_PRICE_DISCOUNT, 0.2);
  assert.equal(discountedMonthlyPrice(100), 80);
  assert.equal(discountedMonthlyPrice(200), 160);
  assert.equal(discountedMonthlyPrice(300), 240);
  assert.equal(discountedMonthlyPrice(400), 320);
  assert.equal(USAGE_CAP_USD, 320);
  assert.equal(VOLUME_TIERS[0].price, 80);
  assert.equal(VOLUME_TIERS[2].name, "Pro");
  assert.equal(VOLUME_TIERS[3].price, 320);
  assert.equal(PLAN_FEATURES.includes("Email support"), true);
  assert.equal(
    PLAN_FEATURES.some((feature) => /live chat/i.test(feature)),
    false,
  );
});

test("Shopify test charges are only for Partner development stores", () => {
  assert.equal(isShopifyTestCharge({ partnerDevelopment: true }), true);
  assert.equal(isShopifyTestCharge({ partnerDevelopment: false }), false);
  assert.equal(isShopifyTestCharge({}), false);
  assert.equal(isShopifyTestCharge({ queryFailed: true }), false);
  assert.equal(
    isShopifyTestCharge({ partnerDevelopment: true, queryFailed: true }),
    false,
  );
});

test("Shopify usage charge follows unique visitors for the period", () => {
  assert.equal(priceForMonthlyVisitors(0), 80);
  assert.equal(priceForMonthlyVisitors(20_000), 80);
  assert.equal(priceForMonthlyVisitors(20_001), 160);
  assert.equal(priceForMonthlyVisitors(50_000), 160);
  assert.equal(priceForMonthlyVisitors(100_000), 240);
  assert.equal(priceForMonthlyVisitors(300_000), 320);
  assert.equal(priceForMonthlyVisitors(1_000_000), 320);
  assert.equal(volumeTierId(100), "20k");
  assert.equal(volumeTierId(80_000), "100k");
  assert.equal(volumeTierId(200_000), "300k");
});
