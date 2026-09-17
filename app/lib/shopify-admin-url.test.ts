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
import { parseThemeNumericId, themeAppEmbedDeepLinkUrl } from "./theme-urls.ts";
import {
  defaultThemeAppEmbedThemeId,
  isSelectableThemeRole,
  themeOptionLabel,
  themeRoleLabel,
} from "./theme-embed-onboarding.ts";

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

test("theme app embed deep link activates the popup-embed on a chosen theme", () => {
  assert.equal(parseThemeNumericId("gid://shopify/OnlineStoreTheme/123456789"), "123456789");
  assert.equal(
    themeAppEmbedDeepLinkUrl("genus-nu8bioiy.myshopify.com", "665bd4ee5621899e9a42f80442eb537d"),
    "https://admin.shopify.com/store/genus-nu8bioiy/themes/current/editor?context=apps&activateAppId=665bd4ee5621899e9a42f80442eb537d/popup-embed",
  );
  assert.equal(
    themeAppEmbedDeepLinkUrl(
      "genus-nu8bioiy.myshopify.com",
      "665bd4ee5621899e9a42f80442eb537d",
      "gid://shopify/OnlineStoreTheme/123456789",
    ),
    "https://admin.shopify.com/store/genus-nu8bioiy/themes/123456789/editor?context=apps&activateAppId=665bd4ee5621899e9a42f80442eb537d/popup-embed",
  );
  const themes = [
    { id: "gid://shopify/OnlineStoreTheme/2", name: "Dawn", role: "UNPUBLISHED" },
    { id: "gid://shopify/OnlineStoreTheme/1", name: "Live Dawn", role: "MAIN" },
  ];
  assert.equal(defaultThemeAppEmbedThemeId(themes), "gid://shopify/OnlineStoreTheme/1");
  assert.equal(themeRoleLabel("MAIN"), "Live");
  assert.equal(themeOptionLabel(themes[1]!), "Live Dawn · Live");
  assert.equal(isSelectableThemeRole("ARCHIVED"), false);
  assert.equal(isSelectableThemeRole("MAIN"), true);
});
