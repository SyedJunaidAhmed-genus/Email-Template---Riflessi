/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS } from "@email-popup/schema";
import { loadRegisteredGame } from "./registry.ts";
import { smashOutcome } from "./slingshot-smash-mount.ts";
import { makeLayout, toppleFrom, toppledCount } from "./slingshot-smash-sim.ts";
import { slingshotSmash } from "./slingshot-smash.ts";

function stubCanvas(document: Document) {
  const create = document.createElement.bind(document);
  document.createElement = ((tag: string, options?: ElementCreationOptions) => {
    const node = create(tag, options);
    if (tag === "canvas") {
      const ctx = {
        setTransform() {},
        fillRect() {},
        beginPath() {},
        arc() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        moveTo() {},
        lineTo() {},
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
      };
      (node as HTMLCanvasElement).getContext = () => ctx as unknown as CanvasRenderingContext2D;
    }
    return node;
  }) as typeof document.createElement;
}

function page() {
  const { window, document } = parseHTML("<html><body><div id='host'></div></body></html>");
  stubCanvas(document as unknown as Document);
  Object.assign(globalThis, {
    document,
    window,
    HTMLElement: window.HTMLElement,
    performance: { now: () => 0 },
    requestAnimationFrame: (cb: FrameRequestCallback) => window.setTimeout(() => cb(0), 0),
    cancelAnimationFrame: (id: number) => window.clearTimeout(id),
  });
  return document.getElementById("host") as HTMLElement;
}

test("scripted topple knocks the tower without a physics engine", () => {
  const tower = makeLayout("tower");
  assert.equal(tower.length, 4);
  assert.equal(makeLayout("pyramid").length, 6);
  assert.equal(makeLayout("wall").length, 6);
  toppleFrom(tower, 0);
  assert.equal(toppledCount(tower), 4);
});

test("slingshot_smash is a skill registry line with three shots", async () => {
  const mod = await loadRegisteredGame("slingshot_smash");
  assert.equal(mod?.id, "slingshot_smash");
  assert.equal(slingshotSmash.meta.category, "skill");
  assert.equal(slingshotSmash.defaultConfig.shots, 3);
  assert.equal(slingshotSmash.defaultConfig.mode, "alwaysWin");
  assert.equal(slingshotSmash.defaultConfig.showSkipButton, true);
  const skip = slingshotSmash.configSchema.find((field) => field.key === "showSkipButton");
  assert.equal(skip && skip.type === "toggle" && skip.locked, true);
  assert.equal(slingshotSmash.validate({ ...slingshotSmash.defaultConfig, showSkipButton: false }).ok, false);
});

test("score tiers use minScore and the merchant fallback reward", () => {
  const config = {
    ...slingshotSmash.defaultConfig,
    mode: "scoreTiers" as const,
    fallbackRewardId: "bronze",
    tiers: [{ key: "gold", label: "Gold", weight: 0, minScore: 3, rewardId: "gold_pack" }],
  };
  assert.equal(smashOutcome(config, 0).outcomeKey, "bronze");
  assert.equal(smashOutcome(config, 3).outcomeKey, "gold_pack");
});

test("reduced motion jumps to the outcome and skip stays on screen", async () => {
  const host = page();
  const events: Array<{ type: string; outcomeKey?: string }> = [];
  const instance = slingshotSmash.mount({
    root: host,
    config: { ...slingshotSmash.defaultConfig, seed: 1 },
    theme: DEFAULT_THEME_TOKENS,
    prefersReducedMotion: true,
    isMobile: true,
    emit: (event) => events.push(event),
    t: (key) => key,
  });
  const skip = [...host.querySelectorAll("button")].find((button) =>
    (button.textContent || "").includes("Skip and claim"),
  );
  assert.equal(skip?.type, "button");
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(events.find((event) => event.type === "complete")?.outcomeKey, "win");
  instance.destroy();
  assert.equal(host.childNodes.length, 0);
});
