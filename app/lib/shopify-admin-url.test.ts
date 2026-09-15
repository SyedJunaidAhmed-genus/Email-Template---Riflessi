/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  klaviyoIntegrationsReturnUrl,
  klaviyoOauthFallbackHtml,
  klaviyoOauthReturnCopy,
  shopifyAdminAppUrl,
  shopifyStoreHandle,
} from "./shopify-admin-url.ts";

test("Shopify admin app URL matches the embedded app path", () => {
  assert.equal(shopifyStoreHandle("genus-nu8bioiy.myshopify.com"), "genus-nu8bioiy");
  assert.equal(
    shopifyAdminAppUrl({
      shopDomain: "genus-nu8bioiy.myshopify.com",
      apiKey: "665bd4ee5621899e9a42f80442eb537d",
      path: "/app/integrations",
      search: { klaviyo: "error", reason: "failed" },
    }),
    "https://admin.shopify.com/store/genus-nu8bioiy/apps/665bd4ee5621899e9a42f80442eb537d/app/integrations?klaviyo=error&reason=failed",
  );
});

test("Klaviyo OAuth return copy covers connected denied expired and failed", () => {
  assert.equal(klaviyoOauthReturnCopy(null, null), null);
  assert.equal(klaviyoOauthReturnCopy("connected", null)?.tone, "success");
  assert.match(klaviyoOauthReturnCopy("error", "denied")?.heading || "", /denied/i);
  assert.match(klaviyoOauthReturnCopy("error", "expired")?.heading || "", /expired/i);
  const failed = klaviyoOauthReturnCopy("error", "failed");
  assert.equal(failed?.heading, "Klaviyo could not connect");
  assert.match(failed?.message || "", /private API key/i);
});

test("Klaviyo return URL prefers the Shopify admin embed", () => {
  const url = klaviyoIntegrationsReturnUrl({
    shopDomain: "genus-nu8bioiy.myshopify.com",
    apiKey: "665bd4ee5621899e9a42f80442eb537d",
    klaviyo: "error",
    reason: "failed",
  });
  assert.match(url, /^https:\/\/admin\.shopify\.com\/store\/genus-nu8bioiy\//);
  assert.match(url, /klaviyo=error/);
  assert.match(url, /reason=failed/);
});

test("fallback HTML is a standalone page when shop is unknown", () => {
  const html = klaviyoOauthFallbackHtml("Klaviyo authorization failed.");
  assert.match(html, /Klaviyo could not connect/);
  assert.doesNotMatch(html, /<script/);
});
