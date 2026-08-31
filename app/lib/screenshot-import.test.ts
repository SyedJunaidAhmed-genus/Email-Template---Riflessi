/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DEFAULT_THEME_TOKENS, validatePopupDocument } from "@email-popup/schema";
import { starterPopupDocument } from "./editor-document.ts";
import {
  addImportedThemeColours,
  allowedImportType,
  checkGeneratedContent,
  colourOfferCopy,
  extractPalette,
  generatedTreeErrors,
  IMPORT_BANNER,
  IMPORT_STARTING_POINT,
  insertGeneratedStep,
  parseModelJson,
  remainingQuota,
  replaceGeneratedStep,
  visionSystemPrompt,
} from "./screenshot-import.ts";

test("quota remaining never goes below zero", () => {
  assert.equal(remainingQuota(0), 20);
  assert.equal(remainingQuota(20), 0);
  assert.equal(remainingQuota(99), 0);
});

test("only png and jpg uploads are accepted", () => {
  assert.equal(allowedImportType("image/png", "shot.png"), "png");
  assert.equal(allowedImportType("image/jpeg", "shot.jpg"), "jpg");
  assert.equal(allowedImportType("image/gif", "shot.gif"), null);
});

test("vision prompt states the ElementNode contract", () => {
  const prompt = visionSystemPrompt(DEFAULT_THEME_TOKENS, { palette: ["#112233"] });
  assert.match(prompt, /only JSON matching ElementNode/);
  assert.match(prompt, /flex layout/);
  assert.match(prompt, /non-empty alt/);
  assert.match(prompt, /typed input/);
  assert.match(prompt, /Maximum tree depth 6/);
  assert.match(prompt, /#112233/);
});

test("invalid model JSON is retried by exposing validator errors", () => {
  assert.throws(() => parseModelJson("not json"));
  const wrapped = parseModelJson("```json\n{\"id\":\"a\",\"type\":\"container\",\"props\":{},\"style\":{}}\n```");
  const checked = checkGeneratedContent(wrapped);
  assert.equal(checked.ok, true);
});

test("generated trees over depth 6 or 40 nodes fail cleanly", () => {
  let node = { id: "n0", type: "container" as const, props: {}, style: {}, children: [] as never[] };
  const deep = { ...node };
  let cursor: { children?: unknown[] } = deep;
  for (let i = 0; i < 8; i += 1) {
    const child = { id: `d${i}`, type: "container" as const, props: {}, style: {}, children: [] };
    cursor.children = [child];
    cursor = child;
  }
  assert.ok(generatedTreeErrors(deep as never).some((error) => /depth/i.test(error)));
  const wide = {
    id: "root",
    type: "container" as const,
    props: {},
    style: {},
    children: Array.from({ length: 41 }, (_, i) => ({
      id: `c${i}`,
      type: "text" as const,
      props: { content: "x", expressionsEnabled: false },
      style: {},
    })),
  };
  const checked = checkGeneratedContent(wide);
  assert.equal(checked.ok, false);
});

test("inserting a generated step keeps the document valid and undoable by replacement", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const next = insertGeneratedStep(
    doc,
    {
      id: "root",
      type: "container",
      props: {},
      style: {},
      children: [{ id: "h", type: "heading1", props: { content: "Sale", expressionsEnabled: false }, style: {} }],
    },
    { hash: "aaa", path: "shop/imports/aaa.png" },
  );
  assert.equal(next.steps.length, doc.steps.length + 1);
  const added = next.steps.at(-1);
  assert.equal(added?.generatedFromImage?.hash, "aaa");
  assert.equal(validatePopupDocument(next).ok, true);
  const replaced = replaceGeneratedStep(
    next,
    added!.id,
    { id: "root2", type: "text", props: { content: "Hi", expressionsEnabled: false }, style: {} },
    { hash: "aaa", path: "shop/imports/aaa.png" },
  );
  assert.equal(replaced.steps.at(-1)?.content.type, "text");
});

test("extracted colours can be added as theme tokens with the spec offer copy", () => {
  const pixels = new Uint8ClampedArray([200, 40, 40, 255, 200, 40, 40, 255, 40, 40, 200, 255]);
  const palette = extractPalette(pixels, 3);
  assert.ok(palette.length >= 1);
  const doc = addImportedThemeColours(starterPopupDocument("v1", "Classic"), palette);
  assert.match(colourOfferCopy(palette.length), /We found \d+ colours in this image\. Add them to your theme\?/);
  assert.ok(Object.keys(doc.theme.colors).some((key) => key.startsWith("import_")));
});

test("editor exposes generate from image, starting point, banner, and regenerate", () => {
  const editor = readFileSync(new URL("../routes/editor.$variantId.tsx", import.meta.url), "utf8");
  const copy = readFileSync(new URL("./screenshot-import.ts", import.meta.url), "utf8");
  assert.match(editor, /Generate from image/);
  assert.match(editor, /IMPORT_STARTING_POINT/);
  assert.match(editor, /IMPORT_BANNER/);
  assert.match(editor, /Regenerate/);
  assert.match(copy, /starting point/);
  assert.match(copy, /Generated from your image — review before publishing/);
  assert.match(IMPORT_BANNER, /review before publishing/);
  assert.match(IMPORT_STARTING_POINT, /starting point/);
});
