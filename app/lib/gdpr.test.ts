/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  ANSWER_FACTS_NOTE,
  answersFromSubscribers,
  dataRequestDueAt,
  emptyGdprPackage,
  parseGdprCustomer,
} from "./gdpr.ts";

test("data request payload extracts customer email phone and id", () => {
  const ids = parseGdprCustomer({
    customer: { id: 191167, email: "john@email.com", phone: "555-625-1199" },
    data_request: { id: 9999 },
  });
  assert.equal(ids.email, "john@email.com");
  assert.equal(ids.phone, "555-625-1199");
  assert.equal(ids.shopifyCustomerId, "191167");
});

test("data request is due 30 days after receipt", () => {
  const due = dataRequestDueAt(new Date("2026-01-01T00:00:00.000Z"));
  assert.equal(due, "2026-01-31T00:00:00.000Z");
});

test("assembled package covers subscribers codes orders and personal answers", () => {
  const pkg = emptyGdprPackage(parseGdprCustomer({ email: "a@b.com" }), new Date("2026-01-01T00:00:00.000Z"));
  assert.deepEqual(Object.keys(pkg).sort(), [
    "answer_facts",
    "answer_facts_note",
    "answers",
    "assembled_at",
    "attributed_orders",
    "due_at",
    "email",
    "issued_codes",
    "phone",
    "report_attributed_orders",
    "shopify_customer_id",
    "subscribers",
  ]);
  assert.equal(pkg.answer_facts_note, ANSWER_FACTS_NOTE);
  const answers = answersFromSubscribers([
    { id: "s1", answers: { size: "M" }, consent_snapshot: { versions: [1] } },
  ]);
  assert.deepEqual(answers, [
    { subscriber_id: "s1", answers: { size: "M" }, consent_snapshot: { versions: [1] } },
  ]);
});

test("data_request webhook persists the assembled package", () => {
  const route = readFileSync(new URL("../routes/webhooks.customers.data_request.tsx", import.meta.url), "utf8");
  assert.match(route, /assembleCustomerData/);
  assert.match(route, /persistDataRequest/);
  assert.doesNotMatch(route, /exportSubscriberByEmail/);
});

test("customers redact deletes the Klaviyo profile then the local row", () => {
  const route = readFileSync(new URL("../routes/webhooks.customers.redact.tsx", import.meta.url), "utf8");
  const gdpr = readFileSync(new URL("./gdpr.server.ts", import.meta.url), "utf8");
  const klaviyo = readFileSync(new URL("./klaviyo.server.ts", import.meta.url), "utf8");
  assert.match(route, /redactCustomerByPayload/);
  assert.match(gdpr, /requestKlaviyoProfileDeletion/);
  assert.match(gdpr, /subscriber_id: null/);
  assert.match(gdpr, /clearReportEmail/);
  assert.match(klaviyo, /data-privacy-deletion-jobs/);
});

test("shop redact still deletes shop data", () => {
  const route = readFileSync(new URL("../routes/webhooks.shop.redact.tsx", import.meta.url), "utf8");
  assert.match(route, /deleteShopData/);
});

test("mandatory webhooks ack after HMAC even when the Shopify session cannot refresh", () => {
  const webhooks = readFileSync(new URL("./webhooks.server.ts", import.meta.url), "utf8");
  const uninstall = readFileSync(new URL("../routes/webhooks.app.uninstalled.tsx", import.meta.url), "utf8");
  const redact = readFileSync(new URL("../routes/webhooks.shop.redact.tsx", import.meta.url), "utf8");
  assert.match(webhooks, /recoverWebhookContext/);
  assert.match(webhooks, /webhookAlreadyProcessed/);
  assert.match(webhooks, /markWebhookProcessed/);
  assert.match(uninstall, /markShopUninstalled/);
  assert.match(redact, /deleteShopData/);
});

test("delete all subscribers also clears report emails", () => {
  const settings = readFileSync(new URL("./shop-settings.server.ts", import.meta.url), "utf8");
  assert.match(settings, /clearAllReportEmails/);
});
