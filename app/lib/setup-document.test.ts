/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validatePopupDocument, type ElementNode } from "@email-popup/schema";
import { starterPopupDocument } from "./editor-document.ts";
import { setShellLogo, shellLogoUrl } from "./shop-settings.ts";
import { skeletonDocument } from "./skeletons.ts";
import { skinnedDocument } from "./skins.ts";
import {
  allowedLogoType,
  applySetupCollection,
  applySetupFirstStep,
  collectLibraryImages,
  filterLibraryImages,
  libraryImagesFromDocuments,
  nextSetupStep,
  parseSetupStep,
  patchFloatingButton,
  patchQuizDraft,
  previousSetupStep,
  readQuizDraft,
  readDesktopPhoto,
  readSetupFirstStep,
  readSetupGameOptions,
  setDesktopPhoto,
  patchSetupGameOptionLabels,
  resolveSetupStep,
  triggerSummary,
} from "./setup-document.ts";
import { patchStyle } from "./editor-properties.ts";

test("setup steps run template through first collection reward triggers then publish", () => {
  assert.equal(resolveSetupStep({ hasCampaign: false, step: null }), "template");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: null }), "theme");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "template" }), "theme");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "logo" }), "logo");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "button" }), "button");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "first" }), "first");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "collection" }), "collection");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "reward" }), "reward");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: "triggers" }), "triggers");
  assert.equal(resolveSetupStep({ hasCampaign: true, step: null, brandDone: true }), "publish");
  assert.equal(parseSetupStep("triggers"), "triggers");
  assert.equal(nextSetupStep("theme"), "logo");
  assert.equal(nextSetupStep("logo"), "button");
  assert.equal(nextSetupStep("button"), "first");
  assert.equal(nextSetupStep("first"), "collection");
  assert.equal(nextSetupStep("collection"), "reward");
  assert.equal(nextSetupStep("reward"), "triggers");
  assert.equal(nextSetupStep("triggers"), "publish");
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
  const wall = patchFloatingButton(doc, { enabled: true, position: "right-wall" });
  assert.equal(wall.settings.floatingButton.position, "right-wall");
  const off = patchFloatingButton(left, { enabled: false });
  assert.equal(off.settings.floatingButton.enabled, false);
  assert.equal(off.settings.floatingButton.position, "bottom-left");
});

test("first step swaps the opener using in-app quiz and games", () => {
  const email = skeletonDocument("plain_email", "d1", "Email");
  assert.equal(readSetupFirstStep(email).kind, "email");
  const quiz = applySetupFirstStep(email, { kind: "quiz" });
  assert.equal(quiz.steps[0]?.type, "question");
  const draft = readQuizDraft(quiz);
  assert.ok(draft && draft.answers.length >= 2);
  const renamed = patchQuizDraft(quiz, {
    questionText: "Who is this for?",
    answers: [
      { id: "a", label: "Myself" },
      { id: "b", label: "Someone else" },
    ],
  });
  assert.equal(readQuizDraft(renamed)?.questionText, "Who is this for?");
  const game = applySetupFirstStep(renamed, { kind: "game", gameId: "mystery_box" });
  assert.equal(game.steps[0]?.type, "game");
  const first = readSetupFirstStep(game);
  assert.equal(first.kind, "game");
  if (first.kind === "game") assert.equal(first.gameId, "mystery_box");
  const options = readSetupGameOptions(game);
  assert.ok(options && options.items.length >= 1);
  assert.ok(options.items.some((item) => item.label));
  const labeled = patchSetupGameOptionLabels(game, [
    { key: options.items[0]!.key, label: "25% OFF" },
    ...options.items.slice(1),
  ]);
  assert.equal(readSetupGameOptions(labeled)?.items[0]?.label, "25% OFF");
  const wheel = applySetupFirstStep(email, { kind: "game", gameId: "spin_wheel" });
  const slices = readSetupGameOptions(wheel);
  assert.ok(slices && slices.fieldKey === "slices");
  assert.ok(slices.items.some((item) => /off/i.test(item.label)));
  assert.ok(game.steps.some((step) => step.type === "capture_email"));
});

function photoAsset(node: ElementNode | undefined): string {
  if (!node) return "";
  if (node.name === "Photo" && typeof node.props.assetId === "string") return node.props.assetId;
  for (const child of node.children ?? []) {
    const found = photoAsset(child);
    if (found) return found;
  }
  return "";
}

test("changing the opener keeps the template photo and the rest of the flow", () => {
  const quiz = skinnedDocument("quiz_email", "nocturne", "doc", "Quiz");
  const asset = photoAsset(quiz.steps[0]?.content);
  assert.ok(asset);
  const wheel = applySetupFirstStep(quiz, { kind: "game", gameId: "spin_wheel" });
  assert.equal(wheel.steps[0]?.type, "game");
  assert.equal(photoAsset(wheel.steps[0]?.content), asset);
  assert.equal(readSetupFirstStep(wheel).kind, "game");
  assert.ok(readSetupGameOptions(wheel)?.items.length);
  assert.equal(wheel.steps.some((step) => step.type === "question"), false);
  assert.ok(wheel.steps.some((step) => step.type === "capture_email"));
  const box = applySetupFirstStep(wheel, { kind: "game", gameId: "mystery_box" });
  assert.equal(photoAsset(box.steps[0]?.content), asset);
  const picked = readSetupFirstStep(box);
  assert.equal(picked.kind, "game");
  if (picked.kind === "game") assert.equal(picked.gameId, "mystery_box");
  const back = applySetupFirstStep(box, { kind: "quiz" });
  assert.equal(back.steps[0]?.type, "question");
  assert.equal(photoAsset(back.steps[0]?.content), asset);
  assert.ok(back.steps.some((step) => step.type === "capture_email"));

  const full = skinnedDocument("game_quiz_email_sms", "studio", "doc", "Full");
  const hero = photoAsset(full.steps[0]?.content);
  const swapped = applySetupFirstStep(full, { kind: "game", gameId: "plinko" });
  assert.equal(photoAsset(swapped.steps[0]?.content), hero);
  assert.equal(swapped.steps.filter((step) => step.type === "game").length, 1);
  assert.equal(swapped.steps.some((step) => step.type === "question"), true);
  assert.ok(swapped.steps.some((step) => step.type === "capture_email"));
});

test("desktop image can be replaced and moved to either side", () => {
  const quiz = skinnedDocument("quiz_email", "nocturne", "doc", "Quiz");
  const updated = setDesktopPhoto(quiz, { assetId: "https://cdn.example/desk.png", side: "right" });
  assert.equal(validatePopupDocument(updated).ok, true);
  for (const step of updated.steps) {
    const kids = step.content.children ?? [];
    const photo = kids[kids.length - 1];
    assert.equal(photo?.name, "Photo");
    assert.equal(photo?.props.assetId, "https://cdn.example/desk.png");
    assert.equal(photo?.visibility?.mobile, false);
    assert.equal(photo?.visibility?.desktop, true);
  }
  assert.equal(readDesktopPhoto(updated)?.side, "right");
  const left = setDesktopPhoto(updated, { side: "left" });
  assert.equal(left.steps[0]?.content.children?.[0]?.name, "Photo");
  assert.equal(readDesktopPhoto(left)?.side, "left");
  assert.equal(left.steps[0]?.content.children?.[0]?.props.assetId, "https://cdn.example/desk.png");

  const plain = skinnedDocument("plain_email", "plainspoken", "doc", "Plain");
  assert.equal(readDesktopPhoto(plain), null);
  const added = setDesktopPhoto(plain, { assetId: "https://cdn.example/new.png", side: "right" });
  assert.equal(validatePopupDocument(added).ok, true);
  assert.equal(readDesktopPhoto(added)?.side, "right");
  assert.equal(added.steps.every((step) => (step.content.children ?? []).some((node) => node.name === "Photo")), true);
});

test("collection keeps phone after email when SMS is on", () => {
  const doc = skeletonDocument("plain_email", "d1", "Email");
  const withSms = applySetupCollection(doc, true);
  const types = withSms.steps.map((step) => step.type);
  assert.ok(types.indexOf("capture_email") < types.indexOf("capture_phone"));
  const off = applySetupCollection(withSms, false);
  assert.equal(off.steps.some((step) => step.type === "capture_phone"), false);
  assert.match(triggerSummary({ kind: "time_delay", seconds: 4, devices: "all" }), /After 4 seconds/);
});

test("setup route covers floating walls first step collection reward triggers and stepper", () => {
  const page = readFileSync(new URL("../routes/app.setup.tsx", import.meta.url), "utf8");
  const wizard = readFileSync(new URL("../components/setup-wizard.tsx", import.meta.url), "utf8");
  const flow = readFileSync(new URL("../components/setup-flow-steps.tsx", import.meta.url), "utf8");
  const preview = readFileSync(new URL("../components/campaign-preview.tsx", import.meta.url), "utf8");
  const editorFrame = readFileSync(new URL("../components/editor-device-frame.tsx", import.meta.url), "utf8");
  assert.match(page, /Use template/);
  assert.match(page, /Publish/);
  assert.match(wizard, /Import from storefront/);
  assert.match(wizard, /Upload logo/);
  assert.match(wizard, /Import logo/);
  assert.match(wizard, /Desktop image/);
  assert.match(wizard, /Upload image/);
  assert.match(wizard, /title="Left"/);
  assert.match(wizard, /title="Right"/);
  assert.match(wizard, /Library/);
  assert.match(wizard, /Use selected/);
  assert.match(wizard, /Bottom left/);
  assert.match(wizard, /Left wall/);
  assert.match(wizard, /Right wall/);
  assert.match(wizard, /No floating button/);
  assert.match(wizard, />px</);
  assert.match(flow, /Select a first step/);
  assert.match(flow, /Highest signup rate/);
  assert.match(flow, /editorGame/);
  assert.match(flow, /spin_wheel/);
  assert.match(flow, /Email and phone collection/);
  assert.match(flow, /Import from storefront/);
  assert.match(flow, /Configure your offer/);
  assert.match(flow, /Create a reward/);
  assert.match(flow, /Time delay/);
  assert.match(flow, /Exit intent/);
  assert.match(flow, /Scroll depth/);
  assert.match(flow, /Build a trigger/);
  assert.match(flow, /aria-label="Create popup"/);
  assert.match(flow, /Add option/);
  assert.match(flow, /Every visitor wins the first prize/);
  assert.match(flow, /Winning prize/);
  assert.match(flow, /even when the wheel shows other prizes/);
  assert.match(preview, /FloatingButtonPreview/);
  assert.match(preview, /left-wall/);
  assert.match(preview, /mountPreviewGames/);
  assert.match(preview, /previewExpressionValues/);
  assert.match(editorFrame, /mountPreviewGames/);
  assert.match(editorFrame, /previewExpressionValues/);
  assert.doesNotMatch(page, /pixel-perfect/i);
  assert.doesNotMatch(wizard, /Not recommended/);
  assert.doesNotMatch(flow, /Not recommended/);
  assert.doesNotMatch(flow, /Smart [Tt]rigger/);
  assert.doesNotMatch(flow, /Smart reward/);
  assert.doesNotMatch(flow, /Opt-in type/);
});

test("campaign screens keep actions visible and template buttons aligned", () => {
  const page = readFileSync(new URL("../routes/app.setup.tsx", import.meta.url), "utf8");
  const wizard = readFileSync(new URL("../components/setup-wizard.tsx", import.meta.url), "utf8");
  const list = readFileSync(new URL("../routes/app.campaigns._index.tsx", import.meta.url), "utf8");
  const editor = readFileSync(new URL("../routes/app.campaigns.$id.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(page, /s-button-group/);
  assert.doesNotMatch(wizard, /s-button-group/);
  assert.doesNotMatch(editor, /s-button-group/);
  assert.match(page, /slot="primary-action"/);
  assert.match(page, />\s*Next\s*</);
  assert.match(page, /template-card-action/);
  assert.match(page, /position:\s*absolute/);
  assert.equal((wizard.match(/stepActions\(\)/g) || []).length, 1);
  assert.match(wizard, /formRef/);
  assert.match(list, /inline-grid !important/);
  assert.match(list, /grid-template-columns:\s*7rem 7rem 7rem/);
  assert.match(list, /width: max-content !important/);
  assert.match(list, /inlineSize="fill"/);
  assert.match(list, /navigate\(`\/app\/campaigns\/\$\{campaign\.id\}`\)/);
  assert.match(list, /variant="secondary"/);
  assert.doesNotMatch(list, /variant="tertiary"/);
  assert.equal((editor.match(/<CampaignSaveActions/g) || []).length, 1);
  assert.match(editor, /slot="secondary-actions"[\s\S]*Cancel/);
  assert.match(editor, /saveFormRef\.current\?\.requestSubmit\(\)/);
});
