/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { contrastRatio, passesAaNonText, passesAaText, themeTextContrastWarnings } from "./contrast.ts";
import { DARK, LIGHT } from "./tokens.ts";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "tokens.css"), "utf8");

function cssVar(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`));
  assert.ok(match, `missing ${name}`);
  return match[1].toUpperCase();
}

test("tokens.css light and dark match the verified Section 10.3 hex values", () => {
  const light = css.split(".ep-editor[data-theme=\"dark\"]")[0];
  const dark = css.split(".ep-editor[data-theme=\"dark\"]")[1];
  assert.equal(cssVar(light, "--ep-paper"), LIGHT.paper.toUpperCase());
  assert.equal(cssVar(light, "--ep-ink"), LIGHT.ink.toUpperCase());
  assert.equal(cssVar(light, "--ep-accent"), LIGHT.accent.toUpperCase());
  assert.equal(cssVar(light, "--ep-accent-ink"), LIGHT.accentInk.toUpperCase());
  assert.equal(cssVar(light, "--ep-select"), LIGHT.select.toUpperCase());
  assert.equal(cssVar(dark, "--ep-paper"), DARK.paper.toUpperCase());
  assert.equal(cssVar(dark, "--ep-ink"), DARK.ink.toUpperCase());
  assert.equal(cssVar(dark, "--ep-accent"), DARK.accent.toUpperCase());
  assert.equal(cssVar(dark, "--ep-accent-ink"), DARK.accentInk.toUpperCase());
  assert.equal(cssVar(dark, "--ep-select"), DARK.select.toUpperCase());
});

test("every Section 10.3 text pair meets WCAG AA 4.5:1", () => {
  for (const theme of [LIGHT, DARK]) {
    assert.ok(passesAaText(theme.ink, theme.paper), `ink on paper ${contrastRatio(theme.ink, theme.paper)}`);
    assert.ok(passesAaText(theme.ink2, theme.paper), "ink-2 on paper");
    assert.ok(passesAaText(theme.muted, theme.paper), "muted on paper");
    assert.ok(passesAaText(theme.accent, theme.paper), "accent text on paper");
    assert.ok(passesAaText(theme.accentInk, theme.accent), "accent-ink on accent fill");
    assert.ok(passesAaText(theme.warn, theme.paper), "warn on paper");
    assert.ok(passesAaText(theme.ok, theme.paper), "ok on paper");
    assert.ok(passesAaText(theme.danger, theme.paper), "danger on paper");
    assert.ok(passesAaText(theme.ink, theme.panel), "ink on panel");
  }
});

test("selection and non-text indicators meet 3:1", () => {
  for (const theme of [LIGHT, DARK]) {
    assert.ok(passesAaNonText(theme.select, theme.paper), "select ring on paper");
    assert.ok(passesAaText(theme.white, theme.select) || passesAaNonText(theme.white, theme.select), "white on select");
  }
});

test("hairline is decorative and fails as body text on paper", () => {
  assert.equal(passesAaText(LIGHT.hairline, LIGHT.paper), false);
  assert.equal(passesAaText(DARK.hairline, DARK.paper), false);
});

test("accent fills use accent-ink, never paper, as the label colour", () => {
  assert.ok(passesAaText(LIGHT.accentInk, LIGHT.accent));
  assert.ok(passesAaText(DARK.accentInk, DARK.accent));
});

test("merchant popup token pairs warn below 4.5:1 and stay quiet when they pass", () => {
  assert.deepEqual(
    themeTextContrastWarnings({
      text: "#111111",
      background: "#FFFFFF",
      accent: "#111111",
      accentForeground: "#FFFFFF",
    }),
    [],
  );
  const warnings = themeTextContrastWarnings({
    text: "#EEEEEE",
    background: "#FFFFFF",
    accent: "#FFFF00",
    accentForeground: "#FFFFFF",
  });
  assert.equal(warnings.length, 2);
  assert.match(warnings[0].message, /You can still save and publish/);
  assert.equal(warnings[0].pair, "text/background");
});

test("editor theme rail wires contrast warnings without blocking publish", () => {
  const route = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../app/routes/editor.$variantId.tsx"), "utf8");
  assert.match(route, /themeTextContrastWarnings/);
  assert.match(route, /intent: "publish"/);
  assert.doesNotMatch(route, /themeTextContrastWarnings\([^)]+\)\.length/);
});

test("theme colours are swatch rows with a live colour chip, not hex-only fields", () => {
  const theme = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../app/components/editor-theme.tsx"), "utf8");
  const swatch = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "ColorSwatch.tsx"), "utf8");
  const picker = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "FontPicker.tsx"), "utf8");
  assert.match(theme, /ColorSwatchRow/);
  assert.match(theme, /AddColorButton/);
  assert.match(theme, /Reset to brand \$\{what\}/);
  assert.match(theme, /what="colors"/);
  assert.match(theme, /sortThemeColorEntries/);
  const workspace = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../app/components/editor-workspace.tsx"), "utf8");
  assert.match(workspace, /ep-editor__modal-layer/);
  assert.match(workspace, /overscroll-behavior:contain/);
  assert.match(workspace, /ep-editor__history-note/);
  assert.match(workspace, /max-height: calc\(5 \* 44px\)/);
  assert.match(workspace, /input:not\(\[type="checkbox"\]\)/);
  assert.match(workspace, /ep-editor__check/);
  assert.match(theme, /FontFamilySelect/);
  assert.match(theme, /NumberInput/);
  assert.match(theme, /unit="px"/);
  assert.match(theme, /brandSchemes/);
  assert.match(swatch, /type="color"/);
  assert.match(picker, /Add custom font/);
  const gameForm = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "GameConfigForm.tsx"), "utf8");
  assert.match(gameForm, /ColorTokenSelect/);
});
