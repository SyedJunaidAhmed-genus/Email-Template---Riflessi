/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  csvAttachmentHeaders,
  exportLinkEmail,
  exportQueuedCopy,
  REPORT_EXPORT_INLINE_MAX,
  shouldQueueReportExport,
} from "./report-export.ts";

test("exports over 5,000 rows are queued instead of streamed", () => {
  assert.equal(shouldQueueReportExport(REPORT_EXPORT_INLINE_MAX), false);
  assert.equal(shouldQueueReportExport(REPORT_EXPORT_INLINE_MAX + 1), true);
  assert.match(exportQueuedCopy("owner@shop.com"), /owner@shop.com/);
  const mail = exportLinkEmail({
    to: "owner@shop.com",
    filename: "attributed.csv",
    url: "https://app.example/app/reports/export/abc",
  });
  assert.equal(mail.to, "owner@shop.com");
  assert.match(mail.text, /https:\/\/app.example\/app\/reports\/export\/abc/);
  assert.match(String(csvAttachmentHeaders("orders.csv")["Content-Disposition"]), /orders.csv/);
});

test("report CSV routes queue large files and do not stream them from the loader", () => {
  const files = [
    "../routes/app.reports.attributed.tsx",
    "../routes/app.reports.driven.tsx",
    "../routes/app.reports.codes.tsx",
    "../routes/app.reports.ltv.tsx",
    "../routes/app.reports.answers.tsx",
    "../routes/app.reports.answer-performance.tsx",
    "../routes/app.reports.games.tsx",
    "../routes/app.reports.funnel.tsx",
    "../routes/app._index.tsx",
    "../routes/app.subscribers._index.tsx",
    "../routes/app.settings.tsx",
    "../routes/app.ab-tests.tsx",
  ];
  for (const file of files) {
    const src = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(src, /finishCsvExport/, file);
    assert.doesNotMatch(src, /not streamed from this page/, file);
  }
  const jobs = readFileSync(new URL("./jobs.server.ts", import.meta.url), "utf8");
  assert.match(jobs, /report_export/);
});
