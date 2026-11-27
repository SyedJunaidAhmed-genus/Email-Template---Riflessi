/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { APP_BRIDGE_CDN_URL, SHOPIFY_API_KEY_META_NAME } from "./app-bridge-document.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function readApp(relativePath: string) {
  return readFileSync(join(root, relativePath), "utf8");
}

test("landing page does not ask merchants to type a shop domain", () => {
  const source = readApp("app/routes/_index/route.tsx");
  assert.doesNotMatch(source, /name=["']shop["']/);
  assert.doesNotMatch(source, /Shop domain/);
  assert.match(source, /Install from the Shopify/);
});

test("auth login does not ask merchants to type a shop domain", () => {
  const source = readApp("app/routes/auth.login/route.tsx");
  assert.doesNotMatch(source, /name=["']shop["']/);
  assert.doesNotMatch(source, /Shop domain/);
  assert.match(source, /Installation always starts on Shopify/);
});

test("custom distribution does not charge through Shopify billing", () => {
  const source = readApp("app/shopify.server.ts");
  const toml = readApp("shopify.app.toml");
  const shell = readApp("app/routes/app.tsx");
  const capture = readApp("app/routes/apps.proxy.capture.tsx");
  const delivery = readApp("app/lib/delivery.server.ts");
  assert.match(source, /AppDistribution\.SingleMerchant/);
  assert.doesNotMatch(source, /billing:/);
  assert.doesNotMatch(source, /BillingInterval/);
  assert.doesNotMatch(toml, /app_subscriptions\/update/);
  assert.doesNotMatch(shell, /\/app\/billing/);
  assert.doesNotMatch(capture, /billing_plan_name/);
  assert.doesNotMatch(delivery, /billing_plan_name/);
});

test("document head loads App Bridge from Shopify CDN before other scripts", () => {
  const source = readApp("app/root.tsx");
  const constants = readApp("app/lib/app-bridge-document.ts");
  assert.match(constants, /shopify-api-key/);
  assert.match(constants, /cdn\.shopify\.com\/shopifycloud\/app-bridge\.js/);
  const metaIndex = source.indexOf("name={SHOPIFY_API_KEY_META_NAME}");
  const bridgeIndex = source.indexOf("src={APP_BRIDGE_CDN_URL}");
  const linksIndex = source.indexOf("<Links");
  assert.ok(metaIndex > 0, "shopify-api-key meta is present");
  assert.ok(bridgeIndex > metaIndex, "App Bridge script follows the api key meta");
  assert.ok(linksIndex > bridgeIndex, "App Bridge is the first script, before Links");
  assert.equal(APP_BRIDGE_CDN_URL, "https://cdn.shopify.com/shopifycloud/app-bridge.js");
  assert.equal(SHOPIFY_API_KEY_META_NAME, "shopify-api-key");
});

test("theme app embed onboarding covers activate, deactivate, templates, and settings", () => {
  const copy = readApp("app/lib/theme-embed-onboarding.ts");
  const setup = readApp("app/routes/app.setup.tsx");
  const settings = readApp("app/routes/app.settings.tsx");
  const support = readApp("app/routes/support.tsx");
  const onboarding = readApp("app/components/theme-app-embed-onboarding.tsx");
  const embed = readApp("extensions/popup-embed/blocks/popup-embed.liquid");
  assert.match(embed, /"target": "body"/);
  assert.match(copy, /Turn the embed on/);
  assert.match(copy, /Turn the embed off/);
  assert.match(copy, /every Online Store template/);
  assert.match(copy, /no settings in the theme editor/);
  assert.match(copy, /Theme to add the embed to/);
  assert.match(copy, /vintage themes/);
  assert.match(onboarding, /themeAppEmbedDeepLinkUrl/);
  assert.match(onboarding, /activateSteps/);
  assert.match(onboarding, /deactivateSteps/);
  assert.doesNotMatch(setup, /ThemeAppEmbedOnboarding/);
  assert.match(settings, /ThemeAppEmbedOnboarding/);
  assert.match(support, /THEME_APP_EMBED_ONBOARDING/);
  assert.match(support, /manualThemeSteps/);
});
