/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  matchesReportSlice,
  needsSliceFacts,
  parseReportFilters,
  reportFilterParams,
  utmFromSearch,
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
    "../routes/app.reports.games.tsx",
    "../routes/app.reports.funnel.tsx",
    "../routes/app.reports.attributed.tsx",
    "../routes/app.reports.driven.tsx",
    "../routes/app.reports.ltv.tsx",
    "../routes/app.reports.codes.tsx",
    "../routes/app.reports.answers.tsx",
    "../routes/app.reports.answer-performance.tsx",
    "../components/report-filters.tsx",
  ];
  for (const file of files) {
    const src = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(src, /ReportFilterBar|parseReportFilters/, file);
  }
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
