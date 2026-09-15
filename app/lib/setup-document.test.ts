/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { starterPopupDocument } from "./editor-document.ts";
import { setShellLogo, shellLogoUrl } from "./shop-settings.ts";
import {
  allowedLogoType,
  collectLibraryImages,
  filterLibraryImages,
  libraryImagesFromDocuments,
  nextSetupStep,
  parseSetupStep,
  patchFloatingButton,
  previousSetupStep,
  resolveSetupStep,
} from "./setup-document.ts";
import { patchStyle } from "./editor-properties.ts";

test("setup steps run template then theme logo button then publish", () => {
  assert.equal(resolveSetupStep({ hasCampaign: false, step: null }), "template");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: null }), "theme");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "template" }), "theme");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "logo" }), "logo");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "button" }), "button");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: null, brandDone: true }), "publish");
  assert.equal(parseSetupStep("button"), "button");
  assert.equal(nextSetupStep("theme"), "logo");
  assert.equal(nextSetupStep("logo"), "button");
  assert.equal(nextSetupStep("button"), "publish");
  assert.equal(previousSetupStep("logo"), "theme");
  assert.equal(previousSetupStep("theme"), null);
});

test("logo upload replaces the shell logo and library lists prior images", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const withLogo = setShellLogo(doc, "https://cdn.example/logo.png");
  assert.equal(shellLogoUrl(withLogo), "https://cdn.example/logo.png");
  const replaced = setShellLogo(withLogo, "https://cdn.example/new.png");
  assert.equal(shellLogoUrl(replaced), "https://cdn.example/new.png");
  assert.equal(replaced.shell.children?.filter((node) => node.type === "image").length, 1);
  const cleared = setShellLogo(replaced, "");
  assert.equal(shellLogoUrl(cleared), "");
  const withHero = patchStyle(
    withLogo,
    "email_copy",
    { background: { kind: "image", assetId: "https://cdn.example/hero.png", fit: "cover", posX: 50, posY: 50 } },
    "all",
  );
  const library = libraryImagesFromDocuments([withHero], ["https://cdn.example/logo.png"]);
  assert.equal(library.length, 2);
  assert.ok(filterLibraryImages(library, "hero").some((item) => item.url.includes("hero")));
  assert.equal(collectLibraryImages(["https://a.png", "https://a.png"]).length, 1);
  assert.equal(allowedLogoType("image/png", "logo.png"), true);
  assert.equal(allowedLogoType("application/pdf", "x.pdf"), false);
});

test("floating button position can be turned on for live preview", () => {
  const doc = starterPopupDocument("v1", "Classic");
  assert.equal(doc.settings.floatingButton.enabled, false);
  const left = patchFloatingButton(doc, { enabled: true, position: "bottom-left" });
  assert.equal(left.settings.floatingButton.enabled, true);
  assert.equal(left.settings.floatingButton.position, "bottom-left");
  const off = patchFloatingButton(left, { enabled: false });
  assert.equal(off.settings.floatingButton.enabled, false);
  assert.equal(off.settings.floatingButton.position, "bottom-left");
});

test("setup route covers template theme logo floating button and publish", () => {
  const page = readFileSync(new URL("../routes/app.setup.tsx", import.meta.url), "utf8");
  const wizard = readFileSync(new URL("../components/setup-wizard.tsx", import.meta.url), "utf8");
  const preview = readFileSync(new URL("../components/campaign-preview.tsx", import.meta.url), "utf8");
  assert.match(page, /Use template/);
  assert.match(page, /Publish/);
  assert.match(wizard, /Import from storefront/);
  assert.match(wizard, /Upload logo/);
  assert.match(wizard, /Import logo/);
  assert.match(wizard, /Library/);
  assert.match(wizard, /Use selected/);
  assert.match(wizard, /Bottom left/);
  assert.match(wizard, /No floating button/);
  assert.match(wizard, />px</);
  assert.match(preview, /FloatingButtonPreview/);
  assert.doesNotMatch(page, /pixel-perfect/i);
  assert.doesNotMatch(wizard, /Not recommended/);
  assert.doesNotMatch(wizard, /left wall/i);
});
