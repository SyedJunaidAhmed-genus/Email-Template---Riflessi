/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS } from "@email-popup/schema";
import { decoyLabels } from "./card-reveal.ts";
import { loadRegisteredGame } from "./registry.ts";
import { pickACard } from "./pick-a-card.ts";

function page() {
  const { window, document } = parseHTML("<html><body><div id='host'></div></body></html>");
  Object.assign(globalThis, { document, window, HTMLElement: window.HTMLElement });
  return document.getElementById("host") as HTMLElement;
}

test("pick_a_card is a registry line using six cards by default", async () => {
  const mod = await loadRegisteredGame("pick_a_card");
  assert.equal(mod?.id, "pick_a_card");
  assert.equal(pickACard.defaultConfig.cardCount, 6);
  assert.equal(pickACard.defaultConfig.columns, 3);
  assert.equal(pickACard.defaultConfig.outcomes[0]?.weight, 100);
});

test("picking a card completes through the shared engine", () => {
  const host = page();
  const events: Array<{ type: string; outcomeKey?: string }> = [];
  const instance = pickACard.mount({
    root: host,
    config: { ...pickACard.defaultConfig, seed: 1 },
    theme: DEFAULT_THEME_TOKENS,
    prefersReducedMotion: true,
    isMobile: false,
    emit: (event) => events.push(event),
    t: (key) => key,
  });
  const buttons = [...host.querySelectorAll("button")];
  assert.equal(buttons.length, 6);
  buttons[2]!.click();
  assert.equal(events.find((event) => event.type === "complete")?.outcomeKey, "win");
  instance.destroy();
});

test("allowMultiplePicks flips further cards without a second complete", () => {
  const host = page();
  const events: Array<{ type: string }> = [];
  pickACard.mount({
    root: host,
    config: { ...pickACard.defaultConfig, allowMultiplePicks: true, seed: 1 },
    theme: DEFAULT_THEME_TOKENS,
    prefersReducedMotion: true,
    isMobile: false,
    emit: (event) => events.push(event),
    t: (key) => key,
  });
  const buttons = [...host.querySelectorAll("button")];
  buttons[0]!.click();
  buttons[1]!.click();
  assert.equal(events.filter((event) => event.type === "start").length, 1);
  assert.equal(events.filter((event) => event.type === "complete").length, 1);
  assert.equal(buttons[0]!.dataset.epOpen, "1");
  assert.equal(buttons[1]!.dataset.epOpen, "1");
});

test("decoy labels never include the winning key's row when others exist", () => {
  const labels = decoyLabels(
    [
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "s2", label: "Miss", weight: 0 },
    ],
    "win",
    2,
    false,
  );
  assert.deepEqual(labels, ["Miss", "Miss"]);
});
