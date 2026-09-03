/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS } from "@email-popup/schema";
import { loadRegisteredGame } from "./registry.ts";
import { mysteryBox } from "./mystery-box.ts";

function page() {
  const { window, document } = parseHTML("<html><body><div id='host'></div></body></html>");
  Object.assign(globalThis, { document, window, HTMLElement: window.HTMLElement });
  return document.getElementById("host") as HTMLElement;
}

test("mystery_box is a registry line and a module", async () => {
  const mod = await loadRegisteredGame("mystery_box");
  assert.equal(mod?.id, "mystery_box");
  assert.equal(mysteryBox.meta.category, "choice");
  assert.equal(mysteryBox.defaultConfig.outcomes[0]?.weight, 100);
});

test("picking a box completes with a real button and aria-live", async () => {
  const host = page();
  const events: Array<{ type: string; outcomeKey?: string }> = [];
  const instance = mysteryBox.mount({
    root: host,
    config: { ...mysteryBox.defaultConfig, seed: 1 },
    theme: DEFAULT_THEME_TOKENS,
    prefersReducedMotion: true,
    isMobile: true,
    emit: (event) => events.push(event),
    t: (key) => key,
  });
  const buttons = [...host.querySelectorAll("button")];
  assert.equal(buttons.length, 3);
  assert.equal(buttons[0]?.type, "button");
  buttons[1]!.click();
  assert.equal(events.some((event) => event.type === "start"), true);
  const done = events.find((event) => event.type === "complete");
  assert.equal(done?.outcomeKey, "win");
  assert.match(host.querySelector("[aria-live='polite']")?.textContent || "", /10% OFF/);
  instance.destroy();
  assert.equal(host.childNodes.length, 0);
});
