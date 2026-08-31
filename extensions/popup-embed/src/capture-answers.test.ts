/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import {
  announceFormError,
  collectGameId,
  collectPopupAnswers,
  validateCaptureFields,
} from "./capture-answers.ts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

test("collects checked quiz keys and skips unchecked radios", () => {
  const { document } = parseHTML("<html><body></body></html>");
  document.body.innerHTML = `
    <form>
      <input type="radio" data-question-key="skin_type" value="dry" />
      <input type="radio" data-question-key="skin_type" value="oily" />
      <input type="checkbox" data-question-key="concerns" value="acne" />
      <input type="checkbox" data-question-key="concerns" value="dryness" />
      <input type="checkbox" data-question-key="opt_in" value="true" />
    </form>
  `;
  const dry = document.querySelector("input[value='dry']") as HTMLInputElement;
  const acne = document.querySelector("input[value='acne']") as HTMLInputElement;
  const dryness = document.querySelector("input[value='dryness']") as HTMLInputElement;
  dry.checked = true;
  acne.checked = true;
  dryness.checked = true;
  assert.deepEqual(collectPopupAnswers(document.body), {
    skin_type: "dry",
    concerns: "acne,dryness",
  });
});

test("reads game result and game id", () => {
  const { document } = parseHTML("<html><body></body></html>");
  document.body.innerHTML = `<div data-ep-game="spin_wheel" data-ep-game-result="10off"></div>`;
  assert.deepEqual(collectPopupAnswers(document.body), { game_result: "10off" });
  assert.equal(collectGameId(document.body), "spin_wheel");
});

test("validateCaptureFields uses merchant empty and invalid copy", () => {
  const { document } = parseHTML("<html><body></body></html>");
  document.body.innerHTML = `
    <form>
      <input type="email" required data-ep-error-empty="Required" data-ep-error-invalid="Invalid" />
    </form>
  `;
  const form = document.querySelector("form") as HTMLFormElement;
  const input = form.querySelector("input") as HTMLInputElement;
  assert.equal(validateCaptureFields(form), "Required");
  input.value = "not-an-email";
  assert.equal(validateCaptureFields(form), "Invalid");
  input.value = "ok@shop.example";
  assert.equal(validateCaptureFields(form), null);
});

test("announceFormError uses a polite live region", () => {
  const { document } = parseHTML("<html><body></body></html>");
  document.body.innerHTML = `<form></form>`;
  const form = document.querySelector("form") as HTMLFormElement;
  announceFormError(form, "Required");
  const live = form.querySelector("[data-ep-form-errors]") as HTMLElement;
  assert.equal(live.getAttribute("aria-live"), "polite");
  assert.equal(live.getAttribute("role"), "status");
  assert.equal(live.textContent, "Required");
  announceFormError(form, "Try again");
  assert.equal(form.querySelectorAll("[data-ep-form-errors]").length, 1);
  assert.equal(live.textContent, "Try again");
});

test("capture bind announces form errors on the storefront", () => {
  const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "app.ts"), "utf8");
  assert.match(app, /validateCaptureFields/);
  assert.match(app, /announceFormError/);
});
