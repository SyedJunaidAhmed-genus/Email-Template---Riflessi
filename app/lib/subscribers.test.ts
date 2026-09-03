/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { clipExport, REPORT_EXPORT_MAX } from "./attribution-report.ts";
import {
  consentLabel,
  formatAnswers,
  subscribersListCsv,
  type SubscriberListRow,
} from "./subscribers.ts";

const sample: SubscriberListRow = {
  id: "s1",
  email: "a@b.com",
  phone: "+1555",
  campaignId: "c1",
  campaignName: "Welcome",
  variantId: "v1",
  variantName: "Variant A",
  gameId: "spin_wheel",
  gameName: "Spin the Wheel",
  answersLabel: "size=M",
  emailConsent: true,
  smsConsent: true,
  consentLabel: "Email · SMS",
  klaviyoStatus: "synced",
  codeIssued: "SAVE10",
  attributedRevenue: 42.5,
  consentSnapshot: { versions: [] },
  createdAt: "2026-01-01T00:00:00Z",
};

test("answers and consent labels are merchant-readable", () => {
  assert.equal(formatAnswers({ size: "M", color: "red" }), "size=M · color=red");
  assert.equal(formatAnswers({}), "—");
  assert.equal(consentLabel(true, true), "Email · SMS");
  assert.equal(consentLabel(false, true), "SMS");
});

test("subscribers csv includes campaign variant game answers consent klaviyo code and revenue", () => {
  const csv = subscribersListCsv([sample]);
  assert.match(csv, /campaign,variant,game,answers,consent,klaviyo,code,attributed_revenue/);
  assert.match(csv, /Welcome/);
  assert.match(csv, /SAVE10/);
  assert.match(csv, /42.5/);
});

test("subscribers route lists spec columns, filters, csv, and consent snapshot drawer", () => {
  const page = readFileSync(new URL("../routes/app.subscribers._index.tsx", import.meta.url), "utf8");
  assert.match(page, /Campaign/);
  assert.match(page, /Variant/);
  assert.match(page, /Game/);
  assert.match(page, /Answers/);
  assert.match(page, /Consent/);
  assert.match(page, /Klaviyo/);
  assert.match(page, /Code/);
  assert.match(page, /Attributed revenue/);
  assert.match(page, /Export CSV/);
  assert.match(page, /consent_snapshot/);
  assert.doesNotMatch(page, /from\("attributed_orders"\)/);
});

test("subscriber export is capped like other reports", () => {
  const clipped = clipExport(Array.from({ length: REPORT_EXPORT_MAX + 3 }, (_, i) => i));
  assert.equal(clipped.rows.length, REPORT_EXPORT_MAX);
  assert.equal(clipped.truncated, true);
});
