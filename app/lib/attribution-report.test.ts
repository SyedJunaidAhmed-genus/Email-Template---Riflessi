/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  attributedOrderCsv,
  baselineAov,
  clipExport,
  codePerformanceCsv,
  drivenOrders,
  ltvPerSubscriber,
  mergeCodeFacts,
  mergeLtvFacts,
  REPORT_EXPORT_MAX,
  toCodePerformance,
  type AttributedOrderRow,
} from "./attribution-report.ts";

const sample: AttributedOrderRow[] = [
  {
    shopifyOrderId: "gid://shopify/Order/1",
    orderedAt: "2026-08-01T12:00:00Z",
    orderTotal: 80,
    currencyCode: "USD",
    subscriberEmail: "a@x.com",
    campaignId: "c1",
    campaignName: "Welcome",
    variantId: "v1",
    variantName: "A",
    gameId: "spin_wheel",
    codeUsed: "WELCOME-1",
    attributionType: "code",
  },
  {
    shopifyOrderId: "gid://shopify/Order/2",
    orderedAt: "2026-08-02T12:00:00Z",
    orderTotal: 40,
    currencyCode: "USD",
    subscriberEmail: "b@x.com",
    campaignId: "c1",
    campaignName: "Welcome",
    variantId: "v1",
    variantName: "A",
    gameId: "spin_wheel",
    codeUsed: "",
    attributionType: "signup_window",
  },
];

test("driven orders are the code-attributed subset", () => {
  const driven = drivenOrders(sample);
  assert.equal(driven.length, 1);
  assert.equal(driven[0]?.shopifyOrderId, "gid://shopify/Order/1");
  assert.ok(sample.length > driven.length);
});

test("LTV is revenue per captured subscriber in the bucket", () => {
  assert.equal(ltvPerSubscriber({ revenue: 240, subscribers: 3 }), 80);
  assert.equal(ltvPerSubscriber({ revenue: 10, subscribers: 0 }), 0);
  const merged = mergeLtvFacts([
    { captureMonth: "2026-08", campaignId: "c1", campaignName: "Welcome", gameId: "spin_wheel", subscribers: 2, orders: 2, revenue: 80 },
    { captureMonth: "2026-08", campaignId: "c1", campaignName: "Welcome", gameId: "spin_wheel", subscribers: 1, orders: 1, revenue: 40 },
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.subscribers, 3);
  assert.equal(merged[0]?.revenue, 120);
});

test("code performance uses issued/redeemed and store baseline AOV", () => {
  const merged = mergeCodeFacts([
    { rewardId: "r1", issued: 10, redeemed: 2, revenue: 80 },
    { rewardId: "r1", issued: 0, redeemed: 2, revenue: 40 },
  ]);
  assert.equal(merged[0]?.issued, 10);
  assert.equal(merged[0]?.redeemed, 4);
  const store = baselineAov(20, 1000);
  assert.equal(store, 50);
  const rows = toCodePerformance(merged, { r1: "Welcome 10%" }, store);
  assert.equal(rows[0]?.redemptionRate, 0.4);
  assert.equal(rows[0]?.averageOrderValue, 30);
  assert.equal(rows[0]?.baselineAov, 50);
  assert.match(codePerformanceCsv(rows), /Store baseline AOV/);
});

test("CSV lists the SPEC 15.6 attributed-order columns; files over 5,000 rows are queued", () => {
  const csv = attributedOrderCsv(sample);
  assert.match(csv, /Order,Date,Subscriber email,Campaign,Variant,Game,Code used,Order total/);
  assert.match(csv, /a@x.com/);
  const clipped = clipExport(Array.from({ length: REPORT_EXPORT_MAX + 10 }, (_, i) => i));
  assert.equal(clipped.rows.length, REPORT_EXPORT_MAX);
  assert.equal(clipped.truncated, true);
  const routes = readFileSync(new URL("../routes/app.reports.attributed.tsx", import.meta.url), "utf8");
  assert.match(routes, /finishCsvExport/);
});

test("attribution report routes do not scan subscribers or attributed_orders", () => {
  for (const name of ["attributed", "driven", "ltv", "codes"]) {
    const route = readFileSync(new URL(`../routes/app.reports.${name}.tsx`, import.meta.url), "utf8");
    assert.doesNotMatch(route, /from\("subscribers"\)/);
    assert.doesNotMatch(route, /from\("attributed_orders"\)/);
  }
  const loaders = readFileSync(new URL("./analytics.server.ts", import.meta.url), "utf8");
  assert.match(loaders, /report_attributed_orders/);
  assert.match(loaders, /report_ltv_facts/);
  assert.match(loaders, /daily_code_facts/);
  assert.match(loaders, /daily_code_slice_facts/);
  assert.match(loaders, /daily_answer_slice_facts/);
  assert.match(loaders, /daily_shop_order_facts/);
  assert.doesNotMatch(loaders, /from\("attributed_orders"\)/);
  assert.doesNotMatch(loaders, /from\("subscribers"\)/);
});
