/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { sliceRowsToCampaignFacts, sliceRowsToShopFacts, sumCodesIssued, type SliceDetailRow } from "./slice-facts.ts";

function row(partial: Partial<SliceDetailRow> & Pick<SliceDetailRow, "reportDate" | "variantId" | "campaignId">): SliceDetailRow {
  return {
    impressions: 0,
    gameStarts: 0,
    gameCompletes: 0,
    submits: 0,
    emails: 0,
    sms: 0,
    attributedRevenue: 0,
    durationBuckets: Array(16).fill(0),
    ...partial,
  };
}

test("slice shop facts add attributed revenue instead of leaving it at zero", () => {
  const { current, trend } = sliceRowsToShopFacts([
    row({
      reportDate: "2026-08-02",
      variantId: "v1",
      campaignId: "c1",
      impressions: 10,
      submits: 2,
      emails: 2,
      sms: 1,
      attributedRevenue: 40,
    }),
    row({
      reportDate: "2026-08-01",
      variantId: "v2",
      campaignId: "c1",
      impressions: 5,
      submits: 1,
      emails: 1,
      sms: 0,
      attributedRevenue: 15,
    }),
  ]);
  assert.equal(current.impressions, 15);
  assert.equal(current.attributed_revenue, 55);
  assert.equal(current.emails_captured, 3);
  assert.equal(trend[0]?.date, "2026-08-01");
  assert.equal(trend[0]?.attributed_revenue, 15);
  assert.equal(trend[1]?.attributed_revenue, 40);
});

test("slice campaign facts group revenue by campaign", () => {
  const totals = sliceRowsToCampaignFacts([
    row({ reportDate: "2026-08-01", variantId: "v1", campaignId: "c1", impressions: 4, attributedRevenue: 10 }),
    row({ reportDate: "2026-08-01", variantId: "v2", campaignId: "c2", impressions: 6, attributedRevenue: 20 }),
    row({ reportDate: "2026-08-02", variantId: "v1", campaignId: "c1", impressions: 1, attributedRevenue: 5 }),
  ]);
  assert.equal(totals.c1?.impressions, 5);
  assert.equal(totals.c1?.attributed_revenue, 15);
  assert.equal(totals.c2?.attributed_revenue, 20);
});

test("codes issued respect the game filter instead of keeping shop-wide counts", () => {
  const games = new Map<string, string | null>([
    ["v1", "spin_wheel"],
    ["v2", "plinko"],
  ]);
  const rows = [
    { campaignId: "c1", variantId: "v1", issued: 10 },
    { campaignId: "c1", variantId: "v2", issued: 4 },
    { campaignId: "c2", variantId: "v2", issued: 7 },
  ];
  assert.deepEqual(sumCodesIssued(rows), { c1: 14, c2: 7 });
  assert.deepEqual(sumCodesIssued(rows, games, "spin_wheel"), { c1: 10 });
});
