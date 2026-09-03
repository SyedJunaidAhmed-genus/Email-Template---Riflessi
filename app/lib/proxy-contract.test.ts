/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PROXY_BODY_MAX_BYTES,
  captureReward,
  contentLengthTooLarge,
  isKnownTrackEvent,
  isUuid,
  requestCountry,
  shopTimezoneFromPayload,
  smsConsentWithoutCheckbox,
  storefrontCampaignConfig,
  trackEventToVariantFacts,
} from "./proxy-contract.ts";

test("content-length over 32 KB is rejected", () => {
  const small = new Request("https://x", { headers: { "content-length": "10" } });
  const big = new Request("https://x", {
    headers: { "content-length": String(PROXY_BODY_MAX_BYTES + 1) },
  });
  assert.equal(contentLengthTooLarge(small), false);
  assert.equal(contentLengthTooLarge(big), true);
});

test("unknown track events are dropped", () => {
  assert.equal(isKnownTrackEvent("impression"), true);
  assert.equal(isKnownTrackEvent("holdout_session"), true);
  assert.equal(isKnownTrackEvent("submit"), false);
  assert.equal(isKnownTrackEvent("hack"), false);
});

test("SMS consent claimed without a checkbox is rejected", () => {
  assert.equal(smsConsentWithoutCheckbox({ smsConsent: true, smsCheckboxChecked: false }), true);
  assert.equal(
    smsConsentWithoutCheckbox({
      consent: { sms: true, smsCheckboxChecked: false },
    }),
    true,
  );
  assert.equal(smsConsentWithoutCheckbox({ smsConsent: true, smsCheckboxChecked: true }), false);
  assert.equal(smsConsentWithoutCheckbox({ smsConsent: false }), false);
});

test("capture reward points at the shop discount URL when a code exists", () => {
  const withCode = captureReward({ shopDomain: "a.myshopify.com", code: "SAVE10" });
  assert.equal(withCode.kind, "code");
  assert.equal(withCode.code, "SAVE10");
  assert.equal(withCode.applyUrl, "https://a.myshopify.com/discount/SAVE10");
  const none = captureReward({ shopDomain: "a.myshopify.com", code: "" });
  assert.equal(none.code, null);
  assert.equal(none.applyUrl, null);
  assert.equal(none.pendingCode, false);
  const pending = captureReward({ shopDomain: "a.myshopify.com", code: null, pendingCode: true });
  assert.equal(pending.pendingCode, true);
  assert.equal(pending.code, null);
});

test("shopTimezone wins over timezone for the embed", () => {
  assert.equal(
    shopTimezoneFromPayload({ shopTimezone: "America/New_York", timezone: "UTC" }),
    "America/New_York",
  );
  assert.equal(shopTimezoneFromPayload({ timezone: "UTC" }), "UTC");
});

test("country is read from Cloudflare then Shopify headers", () => {
  const cf = new Request("https://x", { headers: { "cf-ipcountry": "us" } });
  assert.equal(requestCountry(cf), "US");
  const shopify = new Request("https://x", { headers: { "x-shopify-client-country": "CA" } });
  assert.equal(requestCountry(shopify), "CA");
});

test("storefront campaign config omits the discount code and success copy", () => {
  const stripped = storefrontCampaignConfig({
    headline: "Hi",
    discountCode: "SECRET",
    successMessage: "You are in",
    frequencyDays: 7,
  });
  assert.equal("discountCode" in stripped, false);
  assert.equal("successMessage" in stripped, false);
  assert.equal(stripped.headline, "Hi");
  assert.equal(stripped.frequencyDays, 7);
});

test("track events map onto variant fact counters", () => {
  assert.equal(trackEventToVariantFacts("impression")?.impressions, 1);
  assert.equal(trackEventToVariantFacts("open")?.opens, 1);
  assert.equal(trackEventToVariantFacts("game_start")?.gameStarts, 1);
  assert.equal(trackEventToVariantFacts("game_complete")?.gameCompletes, 1);
  assert.equal(trackEventToVariantFacts("unique")?.impressions, 0);
  assert.equal(trackEventToVariantFacts("holdout_session"), null);
  assert.equal(isUuid("not-a-uuid"), false);
  assert.equal(isUuid("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"), true);
});
