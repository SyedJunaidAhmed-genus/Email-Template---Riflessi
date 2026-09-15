/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  hasCodeSliceFilters,
  hasDimensionFilters,
  matchesReportSlice,
  needsSliceFacts,
  parseReportFilters,
  reportFilterParams,
  utmFromSearch,
  variantsMatchingFilters,
} from "./report-filters.ts";

test("utmFromSearch reads source medium and campaign", () => {
  assert.deepEqual(utmFromSearch("?utm_source=IG&utm_medium=cpc&utm_campaign=Spring"), {
    utmSource: "ig",
    utmMedium: "cpc",
    utmCampaign: "spring",
  });
});

test("parseReportFilters covers SPEC 15.8 and defaults compare on", () => {
  const filters = parseReportFilters(
    new URLSearchParams(
      "campaign=c1&variant=v1&game=spin_wheel&device=mobile&visitor=new&country=us&utm_source=ig&utm_medium=cpc&utm_campaign=spring&page_type=product",
    ),
  );
  assert.equal(filters.campaignId, "c1");
  assert.equal(filters.variantId, "v1");
  assert.equal(filters.gameId, "spin_wheel");
  assert.equal(filters.device, "mobile");
  assert.equal(filters.visitorType, "new");
  assert.equal(filters.country, "US");
  assert.equal(filters.utmSource, "ig");
  assert.equal(filters.pageType, "product");
  assert.equal(filters.compare, true);
  assert.equal(needsSliceFacts(filters), true);
  assert.equal(parseReportFilters(new URLSearchParams("compare=0")).compare, false);
});

test("code and answer reports need sliced facts when a 15.8 dimension is set", () => {
  const empty = parseReportFilters(new URLSearchParams());
  assert.equal(hasDimensionFilters(empty), false);
  assert.equal(hasCodeSliceFilters(empty), false);
  const device = parseReportFilters(new URLSearchParams("device=mobile"));
  assert.equal(hasDimensionFilters(device), true);
  assert.equal(hasCodeSliceFilters(device), true);
  const campaign = parseReportFilters(new URLSearchParams("campaign=c1"));
  assert.equal(hasDimensionFilters(campaign), false);
  assert.equal(hasCodeSliceFilters(campaign), true);
  const rows = [
    { id: "v1", campaignId: "c1", primaryGameId: "spin_wheel" },
    { id: "v2", campaignId: "c1", primaryGameId: "plinko" },
    { id: "v3", campaignId: "c2", primaryGameId: "spin_wheel" },
  ];
  assert.deepEqual(
    variantsMatchingFilters(rows, parseReportFilters(new URLSearchParams("campaign=c1&game=spin_wheel"))).map(
      (row) => row.id,
    ),
    ["v1"],
  );
});

test("matchesReportSlice keeps rows that match every set filter", () => {
  const filters = parseReportFilters(new URLSearchParams("country=US&utm_source=ig&page_type=product"));
  assert.equal(
    matchesReportSlice(
      { country: "US", utmSource: "ig", pageType: "product", campaignId: "c" },
      filters,
    ),
    true,
  );
  assert.equal(
    matchesReportSlice({ country: "CA", utmSource: "ig", pageType: "product" }, filters),
    false,
  );
});

test("Polaris empty options post as all, not as labels into Postgres", () => {
  const leaked = parseReportFilters(
    new URLSearchParams(
      "campaign=All+campaigns&variant=All+variants&game=All+games&device=all&visitor=all",
    ),
  );
  assert.equal(leaked.campaignId, "");
  assert.equal(leaked.variantId, "");
  assert.equal(leaked.gameId, "");
  assert.equal(hasCodeSliceFilters(leaked), false);
  const sentinel = parseReportFilters(new URLSearchParams("campaign=all&variant=all&game=all"));
  assert.equal(sentinel.campaignId, "");
  assert.equal(sentinel.variantId, "");
  assert.equal(sentinel.gameId, "");
});

test("CSV query keeps the same filter set", () => {
  const filters = parseReportFilters(new URLSearchParams("country=gb&device=tablet&compare=0"));
  const params = reportFilterParams(filters, { export: "csv" });
  assert.equal(params.country, "GB");
  assert.equal(params.device, "tablet");
  assert.equal(params.compare, "0");
  assert.equal(params.export, "csv");
});

test("dashboard and every report expose the SPEC 15.8 filter set", () => {
  const files = [
    "../routes/app._index.tsx",
    "../routes/app.reports._index.tsx",
    "../lib/reports/games.server.ts",
    "../lib/reports/funnel.server.ts",
    "../lib/reports/orders.server.ts",
    "../lib/reports/ltv.server.ts",
    "../lib/reports/codes.server.ts",
    "../lib/reports/answers.server.ts",
    "../components/report-filters.tsx",
    "../components/reports/games-report.tsx",
  ];
  for (const file of files) {
    const src = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(src, /ReportFilterBar|parseReportFilters|loadGamesReport/, file);
  }
  const answers = readFileSync(new URL("../lib/reports/answers.server.ts", import.meta.url), "utf8");
  assert.match(answers, /hasDimensionFilters/);
  assert.match(answers, /mergeAnswerQuestions/);
  assert.doesNotMatch(answers, /visible\[0\]/);
  const codes = readFileSync(new URL("../lib/reports/codes.server.ts", import.meta.url), "utf8");
  assert.match(codes, /hasCodeSliceFilters/);
  const ltv = readFileSync(new URL("../lib/reports/ltv.server.ts", import.meta.url), "utf8");
  assert.match(ltv, /sliceQuery/);
  assert.match(ltv, /mergeLtvFacts/);
  const funnel = readFileSync(new URL("../lib/reports/funnel.server.ts", import.meta.url), "utf8");
  assert.match(funnel, /variantsMatchingFilters/);
  assert.match(funnel, /hasDimensionFilters/);
  const games = readFileSync(new URL("../lib/reports/games.server.ts", import.meta.url), "utf8");
  assert.doesNotMatch(games, /moneyFacts/);
  const dashboard = readFileSync(new URL("../routes/app._index.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /hasCodeSliceFilters/);
  assert.match(dashboard, /sliceRowsToShopFacts/);
  assert.match(dashboard, /sumCodesIssued/);
  const bar = readFileSync(new URL("../components/report-filters.tsx", import.meta.url), "utf8");
  for (const label of [
    "Date range",
    "Compare to previous period",
    "Campaign",
    "Variant",
    "Game",
    "Device",
    "Visitor",
    "Country",
    "UTM source",
    "UTM medium",
    "UTM campaign",
    "Page type",
  ]) {
    assert.match(bar, new RegExp(label));
  }
});
