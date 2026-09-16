/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  billingGateAction,
  billingHomePath,
  isBillingReturn,
  unpaidBillingPath,
} from "./billing-gate.ts";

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
    isBillingReturn(new URL("https://app.example/app?plan_handle=starter")),
    true,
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
  assert.equal(billingHomePath(), "/app?subscribed=true");
});
