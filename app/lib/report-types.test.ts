/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  DEFAULT_REPORT_TYPE,
  REPORT_TYPES,
  parseReportType,
  reportQuery,
  reportTypeHref,
} from "./report-types.ts";
import { parseReportFilters } from "./report-filters.ts";

test("parseReportType keeps known types and defaults the rest", () => {
  assert.equal(parseReportType("funnel"), "funnel");
  assert.equal(parseReportType("answer-performance"), "answer-performance");
  assert.equal(parseReportType(null), DEFAULT_REPORT_TYPE);
  assert.equal(parseReportType("nope"), DEFAULT_REPORT_TYPE);
});

test("report type tabs live on /app/reports as a type param", () => {
  const href = reportTypeHref(
    "funnel",
    "type=games&range=30d&campaign=c1&export=csv&queued=1",
  );
  assert.equal(href, "/app/reports?type=funnel&range=30d&campaign=c1");
  const query = reportQuery({
    type: "games",
    rangePreset: "custom",
    start: "2026-01-01",
    end: "2026-01-31",
    filters: parseReportFilters(new URLSearchParams("device=mobile")),
    extra: { export: "csv" },
  });
  assert.match(query, /type=games/);
  assert.match(query, /export=csv/);
  assert.match(query, /start=2026-01-01/);
});

test("side nav lists Reports once; types stay on the reports page", () => {
  const nav = readFileSync(new URL("../routes/app.tsx", import.meta.url), "utf8");
  assert.match(nav, /href="\/app\/reports"/);
  assert.doesNotMatch(nav, /href="\/app\/reports\/funnel"/);
  assert.doesNotMatch(nav, /href="\/app\/reports\/attributed"/);
  const page = readFileSync(new URL("../components/report-nav.tsx", import.meta.url), "utf8");
  assert.match(page, /REPORT_TYPES\.map/);
  assert.match(page, /reportTypeHref\(item\.id/);
  assert.equal(REPORT_TYPES.length, 8);
  assert.deepEqual(
    REPORT_TYPES.map((row) => row.id),
    ["games", "funnel", "attributed", "driven", "ltv", "codes", "answers", "answer-performance"],
  );
});
