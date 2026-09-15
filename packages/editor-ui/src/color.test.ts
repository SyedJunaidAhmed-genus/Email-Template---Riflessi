/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  colorTokenLabel,
  hexForColorInput,
  nextColorTokenKey,
  normalizeThemeHex,
  sortThemeColorEntries,
} from "./color.ts";

test("color labels match Alia-style names without using the raw key", () => {
  assert.equal(colorTokenLabel("text"), "Text");
  assert.equal(colorTokenLabel("accentForeground"), "Accent Foreground");
  assert.equal(colorTokenLabel("color5"), "Color 5");
  assert.equal(colorTokenLabel("import_2"), "Import 2");
});

test("hex fields show a real colour the picker can use", () => {
  assert.equal(normalizeThemeHex("#eeedff"), "#EEEDFF");
  assert.equal(normalizeThemeHex("#abc"), "#AABBCC");
  assert.equal(hexForColorInput("not-a-color"), "#000000");
  assert.equal(hexForColorInput("#B27DE5"), "#B27DE5");
});

test("new theme colours get the next Color N key", () => {
  assert.equal(nextColorTokenKey({ text: "#000", background: "#fff", accent: "#000", accentForeground: "#fff" }), "color5");
  assert.equal(nextColorTokenKey({ color5: "#fff" }), "color6");
});

test("brand colours list in Text Background Accent order", () => {
  const ordered = sortThemeColorEntries(
    { accent: "#111", color5: "#fff", text: "#000", background: "#eee", accentForeground: "#fff" },
    ["text", "background", "accent", "accentForeground"],
  );
  assert.deepEqual(
    ordered.map(([key]) => key),
    ["text", "background", "accent", "accentForeground", "color5"],
  );
});
