/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COUNTRY_TAG_OPTIONS,
  DEFAULT_SHOPIFY_TAG_SETTINGS,
  TAG_COUNTRY_LABEL,
  TAG_CUSTOMERS_LABEL,
  TAG_ORDERS_LABEL,
  campaignSlug,
  customerSignupTags,
  disabledShopifyTagSettings,
  parseShopifyTagSettings,
  resolveCountryTag,
} from "./shopify-tags.ts";

test("tagging defaults are on, country is don't tag", () => {
  const settings = parseShopifyTagSettings({});
  assert.equal(settings.tagCustomers, true);
  assert.equal(settings.tagDrivenOrders, true);
  assert.equal(settings.tagCountry, "dont_tag");
  assert.equal(DEFAULT_SHOPIFY_TAG_SETTINGS.tagCustomers, true);
  assert.equal(TAG_CUSTOMERS_LABEL, "Tag customers");
  assert.equal(TAG_ORDERS_LABEL, "Tag driven orders");
  assert.equal(TAG_COUNTRY_LABEL, "Tag customer country");
  assert.deepEqual(
    COUNTRY_TAG_OPTIONS.map((item) => item.label),
    [
      "Don't tag",
      "Geographic country (from IP address)",
      "Storefront country (from Shopify)",
    ],
  );
});

test("disable turns both tag switches off", () => {
  const off = disabledShopifyTagSettings();
  assert.equal(off.tagCustomers, false);
  assert.equal(off.tagDrivenOrders, false);
  assert.equal(off.tagCountry, "dont_tag");
});

test("customer tags stay short and include campaign, game, and country", () => {
  assert.equal(campaignSlug("Summer Sale 2026!"), "summer-sale-2026");
  assert.deepEqual(
    customerSignupTags({ campaignName: "Welcome", gameId: "spin_wheel", country: "us" }),
    ["email-popup", "email-popup:welcome", "email-popup:game:spin_wheel", "US"],
  );
});

test("country tag follows the three-way mode", () => {
  assert.equal(resolveCountryTag({ mode: "dont_tag", geo: "US", storefront: "CA" }), null);
  assert.equal(resolveCountryTag({ mode: "geo_ip", geo: "us", storefront: "CA" }), "US");
  assert.equal(resolveCountryTag({ mode: "storefront", geo: "US", storefront: "ca" }), "CA");
  assert.equal(resolveCountryTag({ mode: "geo_ip", geo: "USA" }), null);
});
