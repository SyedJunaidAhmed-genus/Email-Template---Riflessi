/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  applyBrandToDocument,
  brandImportFromSettingsData,
  logoRefFromSettingsData,
  resolveShopLogoUrl,
  shopifyFontFamily,
} from "./brand-import.ts";
import { starterPopupDocument } from "./editor-document.ts";

test("Dawn color schemes map onto text background accent tokens", () => {
  const preview = brandImportFromSettingsData({
    current: {
      type_header_font: "poppins_n7",
      type_body_font: "assistant_n4",
      buttons_radius: 8,
      color_schemes: {
        "scheme-1": {
          settings: {
            background: "#faf7f2",
            text: "#1a1714",
            button: "#c45c26",
            button_label: "#ffffff",
          },
        },
        "scheme-2": {
          settings: {
            background: "#111111",
            text: "#f4efe6",
            button: "#f4efe6",
            button_label: "#111111",
          },
        },
      },
    },
  });
  assert.equal(preview.schemes.length, 2);
  assert.equal(preview.schemes[0].colors.accent, "#C45C26");
  assert.equal(preview.fonts.display, "Poppins");
  assert.equal(preview.fonts.body, "Assistant");
  assert.equal(preview.radius, 8);
});

test("uncertain mappings stay as pickable candidates", () => {
  const preview = brandImportFromSettingsData({
    current: {
      color_schemes: {
        a: { settings: { background: "#fff", text: "#000", button: "#000", button_label: "#fff" } },
        b: { settings: { background: "#000", text: "#fff", button: "#fff", button_label: "#000" } },
      },
    },
  });
  assert.equal(preview.schemes.length, 2);
});

test("applying a scheme writes theme tokens used by the popup", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const next = applyBrandToDocument(doc, {
    colors: { text: "#1A1714", background: "#FAF7F2", accent: "#C45C26", accentForeground: "#FFFFFF" },
    fonts: { display: "Poppins", body: "Assistant" },
  });
  assert.equal(next.theme.colors.accent, "#C45C26");
  assert.equal(next.theme.fonts.display.family, "Poppins");
  assert.equal(shopifyFontFamily("source_serif_4_n4"), "Source Serif 4");
});

test("editor import presents multiple storefront schemes instead of picking silently", () => {
  const route = readFileSync(new URL("../routes/editor.$variantId.tsx", import.meta.url), "utf8");
  assert.match(route, /brandSchemes: preview.schemes/);
  assert.match(route, /importStorefrontFonts/);
  assert.doesNotMatch(route, /applyBrandToDocument\(working, \{ colors: scheme.colors, fonts: preview.fonts \}\)/);
});

test("theme logo settings resolve to a storefront file URL", () => {
  assert.equal(
    logoRefFromSettingsData({
      current: { logo: "shopify://shop_images/store-mark.png" },
    }),
    "shopify://shop_images/store-mark.png",
  );
  assert.equal(
    logoRefFromSettingsData({
      current: "Dawn",
      presets: { Dawn: { header_logo: "shopify://shop_images/folder/logo.png" } },
    }),
    "shopify://shop_images/folder/logo.png",
  );
  assert.equal(
    resolveShopLogoUrl("shopify://shop_images/folder/logo.png", "genus-nu8bioiy.myshopify.com"),
    "https://genus-nu8bioiy.myshopify.com/cdn/shop/files/folder/logo.png",
  );
  assert.equal(
    resolveShopLogoUrl("https://cdn.shopify.com/s/files/1/logo.png", "unused.myshopify.com"),
    "https://cdn.shopify.com/s/files/1/logo.png",
  );
});

test("import logo stays clickable in setup and settings", () => {
  const wizard = readFileSync(new URL("../components/setup-wizard.tsx", import.meta.url), "utf8");
  const card = readFileSync(new URL("../components/default-logo-card.tsx", import.meta.url), "utf8");
  const server = readFileSync(new URL("./brand-import.server.ts", import.meta.url), "utf8");
  assert.match(wizard, /Import logo/);
  assert.match(card, /Import logo/);
  assert.doesNotMatch(wizard, /shopLogoUrl \? \{\} : \{ disabled: true \}/);
  assert.doesNotMatch(card, /shopLogoUrl \? \{\} : \{ disabled: true \}/);
  assert.match(server, /loadThemeSettingsLogo/);
  assert.match(server, /THEME_LOGO_FILES_QUERY/);
});

test("setup route is install then template then brand import then publish", () => {
  const page = readFileSync(new URL("../routes/app.setup.tsx", import.meta.url), "utf8");
  const wizard = readFileSync(new URL("../components/setup-wizard.tsx", import.meta.url), "utf8");
  assert.match(page, /Use template/);
  assert.match(wizard, /Import from storefront/);
  assert.match(page, /Publish/);
  assert.doesNotMatch(page, /pixel-perfect/i);
});
