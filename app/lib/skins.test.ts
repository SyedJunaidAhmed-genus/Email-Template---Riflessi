/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { documentCollectsPhone, validatePopupDocument } from "@email-popup/schema";
import { SKELETON_IDS } from "./skeletons.ts";
import { SKIN_IDS, skinnedDocument } from "./skins.ts";
import { galleryItems } from "./gallery.ts";

test("gallery is six skeletons times five skins, quiz first and preselected", () => {
  const items = galleryItems();
  assert.equal(items.length, 30);
  assert.equal(items[0]?.skeleton.id, "quiz_email");
  assert.equal(items[0]?.preselected, true);
  assert.equal(items[0]?.badge, "Highest signup rate");
  const game = items.find((item) => item.skeleton.id === "game_email" && item.skin.id === "studio");
  const plain = items.find((item) => item.skeleton.id === "plain_email" && item.skin.id === "studio");
  assert.equal(game?.badge, "Most popular");
  assert.equal(plain?.badge, "Fastest to set up");
  assert.equal(items.filter((item) => item.badge === "Highest signup rate").length, 1);
});

test("every skinned document validates and keeps consent and No thanks", () => {
  for (const skeletonId of SKELETON_IDS) {
    for (const skinId of SKIN_IDS) {
      const doc = skinnedDocument(skeletonId, skinId, "doc", "Popup");
      const result = validatePopupDocument(doc);
      assert.equal(result.ok, true, `${skeletonId}:${skinId} ${result.ok ? "" : result.errors.join("; ")}`);
      assert.equal(doc.settings.closeButton.delayMs, 0);
      const json = JSON.stringify(doc);
      assert.match(json, /No thanks/);
      if (documentCollectsPhone(doc)) assert.match(json, /consent_block/);
    }
  }
});

test("strip is a bottom banner and nocturne is fullscreen behind a scrim", () => {
  const strip = skinnedDocument("plain_email", "strip", "doc", "Popup");
  const night = skinnedDocument("plain_email", "nocturne", "doc", "Popup");
  const studio = skinnedDocument("plain_email", "studio", "doc", "Popup");
  assert.equal(strip.settings.layout, "banner_bottom");
  assert.equal(night.settings.layout, "fullscreen");
  assert.equal(studio.settings.layout, "modal");
  const nightBg = night.shell.style.background;
  assert.equal(nightBg && "kind" in nightBg ? nightBg.kind : "", "image");
  assert.equal(night.shell.children?.some((child) => child.id === "doc_scrim"), true);
  assert.equal(night.shell.style.background && "kind" in night.shell.style.background
    ? night.shell.style.background.kind
    : "", "image");
  assert.match(JSON.stringify(studio.steps[0]?.content.style.size), /360/);
});

test("skin copy restyles email and reward, not the SMS step", () => {
  const doc = skinnedDocument("email_sms", "studio", "doc", "Popup");
  const email = JSON.stringify(doc.steps.find((step) => step.type === "capture_email"));
  const phone = JSON.stringify(doc.steps.find((step) => step.type === "capture_phone"));
  assert.match(email, /Get 10% off your first order/);
  assert.match(email, /Unlock my discount/);
  assert.match(phone, /Want it by text too\?/);
  assert.match(phone, /Text me the code/);
  assert.equal(phone.includes("Unlock my discount"), false);
});
