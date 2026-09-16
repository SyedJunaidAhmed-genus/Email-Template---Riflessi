/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALL_PLANS,
  GROWTH_PLAN,
  LIST_PRICES_MONTHLY,
  PLAN_PRICE_DISCOUNT,
  PLAN_PRICES_MONTHLY,
  SCALE_PLAN,
  STARTER_PLAN,
  UNLIMITED_PLAN,
  discountedMonthlyPrice,
} from "../constants/billing.ts";

test("charged monthly prices are 20% off the screenshot list prices as whole dollars", () => {
  assert.equal(PLAN_PRICE_DISCOUNT, 0.2);
  assert.equal(LIST_PRICES_MONTHLY[STARTER_PLAN], 100);
  assert.equal(LIST_PRICES_MONTHLY[GROWTH_PLAN], 200);
  assert.equal(LIST_PRICES_MONTHLY[UNLIMITED_PLAN], 300);
  assert.equal(LIST_PRICES_MONTHLY[SCALE_PLAN], 400);
  assert.equal(PLAN_PRICES_MONTHLY[STARTER_PLAN], 80);
  assert.equal(PLAN_PRICES_MONTHLY[GROWTH_PLAN], 160);
  assert.equal(PLAN_PRICES_MONTHLY[UNLIMITED_PLAN], 240);
  assert.equal(PLAN_PRICES_MONTHLY[SCALE_PLAN], 320);
  assert.equal(discountedMonthlyPrice(100), 80);
  assert.equal(discountedMonthlyPrice(200), 160);
  assert.equal(discountedMonthlyPrice(300), 240);
  assert.equal(discountedMonthlyPrice(400), 320);
  assert.deepEqual([...ALL_PLANS], [STARTER_PLAN, GROWTH_PLAN, UNLIMITED_PLAN, SCALE_PLAN]);
});
