/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  HOLDOUT_MIN_SESSIONS,
  buildCampaignRows,
  campaignRowsToCsv,
  dailyIncrementalSeries,
  fillShopTrend,
  incrementalFromHoldout,
  parseCampaignSort,
  periodDelta,
  sortCampaignRows,
  sparklineRates,
} from "./dashboard.ts";

test("periodDelta is previous-period percent change and null when previous is zero", () => {
  assert.equal(periodDelta(120, 100), 0.2);
  assert.equal(periodDelta(80, 100), -0.2);
  assert.equal(periodDelta(50, 0), null);
});

test("fillShopTrend inserts zero days so sparklines and the chart stay aligned", () => {
  const filled = fillShopTrend(
    [
      {
        date: "2026-08-01",
        impressions: 10,
        unique_visitors: 8,
        submits: 2,
        emails_captured: 2,
        sms_captured: 1,
        attributed_revenue: 40,
      },
      {
        date: "2026-08-03",
        impressions: 20,
        unique_visitors: 12,
        submits: 4,
        emails_captured: 3,
        sms_captured: 0,
        attributed_revenue: 80,
      },
    ],
    "2026-08-01",
    "2026-08-03",
  );
  assert.equal(filled.length, 3);
  assert.equal(filled[1]?.emails_captured, 0);
  assert.equal(filled[1]?.date, "2026-08-02");
  assert.deepEqual(sparklineRates(filled), [0.2, 0, 0.2]);
});

test("incremental revenue matches the holdout formula and does not hide a loss", () => {
  const specExample = incrementalFromHoldout({
    holdoutSessions: 71028,
    exposedSessions: 75801,
    holdoutOrders: 1000,
    exposedOrders: 1200,
    holdoutRevenue: 449149,
    exposedRevenue: 497118,
  });
  const exposedRps = 497118 / 75801;
  const holdoutRps = 449149 / 71028;
  assert.ok(Math.abs(specExample.incrementalRevenue - (exposedRps - holdoutRps) * 75801) < 1e-6);
  assert.ok(specExample.lift !== null && Math.abs(specExample.lift - (exposedRps - holdoutRps) / holdoutRps) < 1e-9);
  assert.equal(specExample.ready, true);

  const losing = incrementalFromHoldout({
    holdoutSessions: 2000,
    exposedSessions: 2000,
    holdoutOrders: 100,
    exposedOrders: 80,
    holdoutRevenue: 10000,
    exposedRevenue: 8000,
  });
  assert.equal(losing.incrementalRevenue, -2000);
  assert.equal(losing.ready, true);
  assert.ok(losing.ciLow <= losing.incrementalRevenue);
  assert.ok(losing.ciHigh >= losing.incrementalRevenue);
});

test("incremental headline stays suppressed below 1,000 sessions per arm", () => {
  const early = incrementalFromHoldout({
    holdoutSessions: 400,
    exposedSessions: 900,
    holdoutOrders: 10,
    exposedOrders: 20,
    holdoutRevenue: 500,
    exposedRevenue: 1200,
  });
  assert.equal(early.ready, false);
  assert.equal(early.sessionsNeeded, HOLDOUT_MIN_SESSIONS - 400);
});

test("daily incremental series uses the same formula per day", () => {
  const series = dailyIncrementalSeries([
    {
      date: "2026-08-01",
      holdoutSessions: 10,
      exposedSessions: 10,
      holdoutOrders: 1,
      exposedOrders: 2,
      holdoutRevenue: 100,
      exposedRevenue: 150,
    },
  ]);
  assert.equal(series[0], 50);
});

test("campaign table rows sort, trend from submit rate vs previous period, and CSV export the spec columns", () => {
  const rows = buildCampaignRows([
    {
      id: "a",
      name: "Welcome",
      status: "published",
      current: { impressions: 100, submits: 10, emails_captured: 8, sms_captured: 2, attributed_revenue: 120.5 },
      previous: { impressions: 80, submits: 16, emails_captured: 10, sms_captured: 1, attributed_revenue: 90 },
      codesIssued: 7,
      attributedRevenue: 120.5,
    },
    {
      id: "b",
      name: "Sale",
      status: "draft",
      current: { impressions: 50, submits: 20, emails_captured: 19, sms_captured: 0, attributed_revenue: 0 },
      previous: { impressions: 40, submits: 5, emails_captured: 4, sms_captured: 0, attributed_revenue: 0 },
      codesIssued: 1,
      attributedRevenue: 0,
    },
  ]);
  assert.equal(rows[0]?.trend, "down");
  assert.equal(rows[1]?.trend, "up");
  assert.equal(rows[0]?.submitRate, 0.1);

  const sorted = sortCampaignRows(rows, "emails", "desc");
  assert.equal(sorted[0]?.name, "Sale");

  const parsed = parseCampaignSort("submitRate", "asc");
  assert.deepEqual(parsed, { key: "submitRate", dir: "asc" });
  assert.equal(parseCampaignSort("nope", null).key, "impressions");
  assert.equal(parseCampaignSort("name", null).dir, "desc");

  const csv = campaignRowsToCsv(sorted, "USD");
  assert.match(csv, /Name,Status,Impressions,Submits,Submit rate,Emails,SMS,Codes issued,Attributed revenue \(USD\),Trend/);
  assert.match(csv, /Sale,draft,50,20,0.4,19,0,1,0,up/);
});

test("campaign trend stays flat when compare is off so zeros are not an invented lift", () => {
  const rows = buildCampaignRows(
    [
      {
        id: "a",
        name: "Welcome",
        status: "published",
        current: { impressions: 100, submits: 10, emails_captured: 8, sms_captured: 2, attributed_revenue: 120 },
        previous: { impressions: 0, submits: 0, emails_captured: 0, sms_captured: 0, attributed_revenue: 0 },
        codesIssued: 7,
        attributedRevenue: 120,
      },
    ],
    { compare: false },
  );
  assert.equal(rows[0]?.trend, "flat");
  assert.equal(
    buildCampaignRows([
      {
        id: "a",
        name: "Welcome",
        status: "published",
        current: { impressions: 100, submits: 10, emails_captured: 8, sms_captured: 2, attributed_revenue: 120 },
        previous: { impressions: 0, submits: 0, emails_captured: 0, sms_captured: 0, attributed_revenue: 0 },
        codesIssued: 7,
        attributedRevenue: 120,
      },
    ])[0]?.trend,
    "up",
  );
});

test("dashboard fact loaders never scan attributed_orders", () => {
  const src = readFileSync(new URL("./analytics.server.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /from\("attributed_orders"\)/);
  const route = readFileSync(new URL("../routes/app._index.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(route, /attributed_orders/);
  assert.match(route, /\/app\/setup/);
  assert.match(route, /hasCodeSliceFilters/);
  assert.match(route, /sliceRowsToShopFacts/);
  assert.match(route, /showHoldout/);
  assert.match(route, /showCompare/);
  assert.match(route, /sumCodesIssued/);
  assert.match(route, /compare: filters.compare/);
  assert.match(src, /daily_code_slice_facts/);
});
