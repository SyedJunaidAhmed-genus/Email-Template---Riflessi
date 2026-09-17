/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  billingGateAction,
  billingHomePath,
  hostedPricingPlansUrl,
  isBillingReturn,
  unpaidBillingPath,
  withBillingReturnParams,
} from "./billing-gate.ts";
import { USAGE_PLAN_HANDLE } from "../constants/billing.ts";

test("treats Shopify billing return params as a billing return", () => {
  assert.equal(
    isBillingReturn(new URL("https://app.example/app?subscribed=true")),
    true,
  );
  assert.equal(
    isBillingReturn(new URL("https://app.example/app?charge_id=123")),
    true,
  );
  assert.equal(
    isBillingReturn(new URL(`https://app.example/app?plan_handle=${USAGE_PLAN_HANDLE}`)),
    true,
  );
  assert.equal(
    isBillingReturn(new URL("https://app.example/app?plan_handle=starter")),
    false,
  );
  assert.equal(
    isBillingReturn(new URL("https://app.example/app?shop=demo.myshopify.com")),
    false,
  );
});

test("keeps unpaid merchants on the plan page and sends everyone else to billing", () => {
  assert.equal(
    billingGateAction({
      hasPaidPlan: false,
      isBillingReturn: false,
      onBillingPage: true,
    }),
    "allow",
  );
  assert.equal(
    billingGateAction({
      hasPaidPlan: false,
      isBillingReturn: false,
      onBillingPage: false,
    }),
    "app-billing",
  );
  assert.equal(unpaidBillingPath(), "/app/billing");
});

test("lets a paid merchant through and holds a billing return on home while Shopify confirms", () => {
  assert.equal(
    billingGateAction({
      hasPaidPlan: true,
      isBillingReturn: false,
      onBillingPage: false,
    }),
    "allow",
  );
  assert.equal(
    billingGateAction({
      hasPaidPlan: false,
      isBillingReturn: true,
      onBillingPage: false,
    }),
    "confirming",
  );
  assert.equal(billingHomePath(), `/app?subscribed=true&plan_handle=${USAGE_PLAN_HANDLE}`);
});

test("keeps the Email Popup plan handle when redirecting a billing return to setup", () => {
  const from = new URL(
    `https://app.example/app?plan_handle=${USAGE_PLAN_HANDLE}&shop=demo.myshopify.com`,
  );
  assert.equal(
    withBillingReturnParams("/app/setup", from),
    `/app/setup?plan_handle=${USAGE_PLAN_HANDLE}`,
  );
  assert.equal(
    withBillingReturnParams("/app/setup", new URL("https://app.example/app")),
    "/app/setup",
  );
  assert.equal(
    hostedPricingPlansUrl("demo.myshopify.com", "email-popup-13"),
    "https://admin.shopify.com/store/demo/charges/email-popup-13/pricing_plans",
  );
});
