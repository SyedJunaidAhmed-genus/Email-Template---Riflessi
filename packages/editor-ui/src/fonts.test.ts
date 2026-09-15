/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { filterFonts, nextStyleKey, textStyleSummary } from "./fonts.ts";

test("font search finds Alia-style display and body families", () => {
  assert.ok(filterFonts("popp").includes("Poppins"));
  assert.ok(filterFonts("sora").includes("Sora"));
  assert.ok(filterFonts("nunito").includes("Nunito"));
  assert.equal(filterFonts("zzzz").length, 0);
});

test("text style rows summarise like 34px Inter 700", () => {
  assert.equal(
    textStyleSummary(
      { size: 34, weight: 700, fontRef: "display" },
      { display: { family: "Inter" }, body: { family: "Inter" } },
    ),
    "34px Inter 700",
  );
});

test("new shared styles get a unique key", () => {
  assert.equal(nextStyleKey({ heading1: {}, body: {} }, "style"), "style1");
  assert.equal(nextStyleKey({ style1: {} }, "style"), "style2");
});
