/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { collectGameId, collectPopupAnswers } from "./capture-answers.ts";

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
