/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { starterPopupDocument } from "./editor-document.ts";
import { validatePopupDocument } from "@email-popup/schema";
import {
  applyDefaultLogo,
  customEventNameList,
  fitShellLogo,
  HOUSEKEEPING_LABEL,
  parseIanaTimezone,
  parseShopExtraSettings,
  setShellLogo,
  SIGNUP_HOOK_SCOPE,
  subscribersCsv,
} from "./shop-settings.ts";

test("housekeeping defaults on and retention blank means until deleted", () => {
  const extra = parseShopExtraSettings({});
  assert.equal(extra.deleteExpiredCodes, true);
  assert.equal(extra.subscriberRetentionDays, null);
  assert.equal(HOUSEKEEPING_LABEL, "Delete expired unredeemed discount codes");
});

test("default logo is inserted into the shell without removing the placeholder", () => {
  const next = applyDefaultLogo(starterPopupDocument("v1", "Classic"), "https://cdn.example/logo.png");
  assert.equal(next.shell.children?.[0]?.type, "image");
  assert.equal(next.shell.children?.[0]?.props.assetId, "https://cdn.example/logo.png");
  assert.match(String(next.shell.children?.[0]?.style.customCss), /align-self:center/);
  assert.match(String(next.shell.children?.[0]?.style.customCss), /object-fit:contain/);
  assert.match(String(next.shell.children?.[0]?.style.customCss), /max-height:56px/);
  assert.equal(next.shell.children?.[0]?.style.size?.width?.unit, "auto");
  assert.equal(next.shell.children?.[0]?.style.size?.maxHeight?.value, 56);
  assert.equal(next.shell.children?.[0]?.style.size?.maxWidth?.value, 168);
  assert.equal(next.shell.children?.[0]?.style.margin?.bottom?.value, 12);
  assert.equal(next.shell.children?.[0]?.visibility, undefined);
  const cleared = setShellLogo(next, "");
  assert.equal(cleared.shell.children?.some((node) => node.name === "Logo"), false);
  assert.equal(next.shell.children?.some((node) => node.type === "placeholder"), true);
  assert.equal(validatePopupDocument(next).ok, true);
  const again = applyDefaultLogo(next, "https://cdn.example/other.png");
  assert.equal(again.shell.children?.filter((node) => node.type === "image").length, 1);
  const replaced = setShellLogo(next, "https://cdn.example/other.png");
  assert.equal(replaced.shell.children?.[0]?.props.assetId, "https://cdn.example/other.png");
  assert.match(String(replaced.shell.children?.[0]?.style.customCss), /align-self:center/);
  const legacy = setShellLogo(starterPopupDocument("v1", "Classic"), "https://cdn.example/logo.png");
  const logo = legacy.shell.children?.[0];
  assert.ok(logo);
  logo.style = {
    ...logo.style,
    size: { width: { value: 120, unit: "px" }, maxHeight: { value: 48, unit: "px" } },
  };
  const fitted = fitShellLogo(legacy);
  assert.equal(fitted.shell.children?.[0]?.style.size?.maxHeight?.value, 56);
  assert.equal(fitted.shell.children?.[0]?.style.size?.width?.unit, "auto");
  const custom = setShellLogo(starterPopupDocument("v1", "Classic"), "https://cdn.example/logo.png");
  const mark = custom.shell.children?.[0];
  assert.ok(mark);
  mark.style = { ...mark.style, size: { width: { value: 80, unit: "px" }, maxHeight: { value: 80, unit: "px" } } };
  assert.equal(fitShellLogo(custom).shell.children?.[0]?.style.size?.width?.value, 80);
});

test("timezone rejects unknown IANA names", () => {
  assert.equal(parseIanaTimezone("America/New_York"), "America/New_York");
  assert.equal(parseIanaTimezone("not-a-zone", "UTC"), "UTC");
});

test("signup hook documents the spec scope", () => {
  assert.equal(SIGNUP_HOOK_SCOPE, "email, phone, name, answers, campaign, variant, game, code");
  assert.deepEqual(customEventNameList("ep:open, promo"), ["open", "promo"]);
});

test("subscriber export is csv and settings page exposes the 18.3 controls", () => {
  const csv = subscribersCsv([{ email: "a@b.com", phone: null, created_at: "2026-01-01" }]);
  assert.match(csv, /email,phone,captured/);
  assert.match(csv, /a@b.com/);
  const page = readFileSync(new URL("../routes/app.settings.tsx", import.meta.url), "utf8");
  const card = readFileSync(new URL("../components/default-logo-card.tsx", import.meta.url), "utf8");
  assert.match(card, /Default logo/);
  assert.match(page, /DefaultLogoCard/);
  assert.match(page, /Dashboard timezone/);
  assert.match(page, /s-select name="timeZone"/);
  assert.match(card, />\s*Upload\s*</);
  assert.match(card, /Import logo/);
  assert.match(card, /Library/);
  assert.match(card, /Reimport logo/);
  assert.doesNotMatch(card, /shopLogoUrl \? \{\} : \{ disabled: true \}/);
  assert.doesNotMatch(page, /Logo URL/);
  assert.match(page, /Export all subscribers/);
  assert.match(page, /Delete all subscriber data/);
  assert.match(page, /HOUSEKEEPING_LABEL/);
  assert.match(page, /Timezone/);
  assert.match(page, /Execute code on signup/);
  assert.match(page, /custom event names/i);
  assert.match(HOUSEKEEPING_LABEL, /expired unredeemed/);
});

test("housekeeping deletes the Shopify discount and marks issued_codes, never the row", () => {
  const server = readFileSync(new URL("./shop-settings.server.ts", import.meta.url), "utf8");
  const discounts = readFileSync(new URL("./shopify-discounts.server.ts", import.meta.url), "utf8");
  const jobs = readFileSync(new URL("./jobs.server.ts", import.meta.url), "utf8");
  assert.match(server, /cleanupExpiredUnredeemedDiscounts/);
  assert.match(server, /cleaned_at/);
  assert.match(server, /shopify_discount_id: null/);
  assert.doesNotMatch(server, /from\("issued_codes"\)\s*\.delete\(/);
  assert.match(discounts, /discountCodeDelete/);
  assert.match(jobs, /CODE_CLEANUP_INTERVAL_MS/);
  assert.match(jobs, /ensureCodeCleanupJob/);
});
