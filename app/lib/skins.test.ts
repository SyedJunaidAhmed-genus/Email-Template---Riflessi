/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { documentCollectsPhone, validatePopupDocument } from "@email-popup/schema";
import { SKELETON_IDS } from "./skeletons.ts";
import type { ElementNode } from "@email-popup/schema";
import { SKIN_IDS, getSkin, skinnedDocument } from "./skins.ts";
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

test("strip is a bottom banner and nocturne is fullscreen", () => {
  const strip = skinnedDocument("plain_email", "strip", "doc", "Popup");
  const night = skinnedDocument("plain_email", "nocturne", "doc", "Popup");
  const studio = skinnedDocument("plain_email", "studio", "doc", "Popup");
  assert.equal(strip.settings.layout, "banner_bottom");
  assert.equal(night.settings.layout, "fullscreen");
  assert.equal(studio.settings.layout, "modal");
  assert.equal(night.shell.children?.some((child) => child.id === "doc_scrim"), false);
  assert.equal(night.shell.style.size?.width?.value, 100);
  assert.equal(night.shell.style.size?.height?.value, 100);
});

function photos(node: ElementNode): ElementNode[] {
  const found = node.name === "Photo" ? [node] : [];
  for (const child of node.children ?? []) found.push(...photos(child));
  return found;
}

test("photo templates split desktop left or right and hide the photo on mobile", () => {
  let left = 0;
  let right = 0;
  for (const skeletonId of SKELETON_IDS) {
    for (const skinId of ["studio", "sunbeam", "nocturne"] as const) {
      const doc = skinnedDocument(skeletonId, skinId, "doc", "Popup");
      const sides = new Set<"left" | "right">();
      for (const step of doc.steps) {
        assert.equal(step.content.style.layout?.direction, "row", `${skeletonId}:${skinId}:${step.id}`);
        assert.equal(step.content.style.responsive?.mobile?.layout?.direction, "column");
        assert.equal(step.content.style.responsive?.mobile?.layout?.alignMain, "center");
        assert.equal(step.content.style.responsive?.mobile?.layout?.alignCross, "center");
        const kids = step.content.children ?? [];
        const photo = kids.find((node) => node.name === "Photo");
        const activity = kids.find((node) => node.name !== "Photo");
        assert.ok(photo, `${skeletonId}:${skinId}:${step.id} photo`);
        assert.ok(activity, `${skeletonId}:${skinId}:${step.id} activity`);
        assert.equal(photo.visibility?.mobile, false);
        assert.equal(photo.visibility?.desktop, true);
        assert.equal(photos(activity).length, 0);
        sides.add(kids[0]?.name === "Photo" ? "left" : "right");
        const body = JSON.stringify(activity);
        if (step.type === "game") assert.match(body, /"type":"game"/);
        if (step.type === "question") assert.match(body, /choice_group/);
        if (step.type === "capture_email") assert.match(body, /input_email/);
        assert.equal(activity.style.responsive?.mobile?.layout?.alignMain, "center");
        assert.equal(activity.style.responsive?.mobile?.layout?.alignCross, "center");
        if (step.type === "game" || step.type === "question") {
          assert.equal(activity.style.layout?.alignMain, "center");
        }
      }
      assert.equal(sides.size, 1);
      if (sides.has("left")) left += 1;
      else right += 1;
    }
    for (const skinId of ["plainspoken", "strip"] as const) {
      const doc = skinnedDocument(skeletonId, skinId, "doc", "Popup");
      for (const step of doc.steps) assert.equal(photos(step.content).length, 0);
    }
  }
  assert.ok(left > 0, "at least one template keeps the photo on the left");
  assert.ok(right > 0, "at least one template keeps the photo on the right");
});

test("later steps space content by 5px and quiz or game centers on desktop", () => {
  const quiz = skinnedDocument("quiz_email", "plainspoken", "doc", "Popup");
  const question = quiz.steps[0];
  assert.ok(question);
  assert.equal(question.content.style.layout?.alignMain, "center");
  assert.equal(question.content.style.responsive?.mobile?.layout?.alignMain, "center");
  assert.equal(question.content.style.responsive?.mobile?.layout?.alignCross, "center");
  const email = quiz.steps[1];
  assert.ok(email);
  assert.equal(email.content.style.responsive?.mobile?.layout?.alignMain, "center");
  const emailBody = email.content.children?.[0];
  assert.equal(emailBody?.style.layout?.gap?.value, 5);
  const form = emailBody?.children?.find((node) => node.type === "form");
  assert.equal(form?.style.layout?.gap?.value, 5);
  const first = skinnedDocument("plain_email", "plainspoken", "doc", "Popup").steps[0];
  assert.equal(first?.content.children?.[0]?.style.layout?.gap?.value, undefined);
  assert.equal(first?.content.style.responsive?.mobile?.layout?.alignMain, "center");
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

test("plainspoken and strip thumbnails draw a layout instead of a blank swatch", () => {
  for (const id of ["plainspoken", "strip"] as const) {
    const skin = getSkin(id);
    assert.ok(skin);
    const svg = decodeURIComponent(skin.thumbnail);
    assert.ok((svg.match(/<rect/g) || []).length >= 4, id);
    assert.equal(skin.assets.hero, undefined);
  }
});
