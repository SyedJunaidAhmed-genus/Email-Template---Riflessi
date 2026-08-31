/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS } from "@email-popup/schema";
import { loadRegisteredGame } from "./registry.ts";
import { hopperOutcome } from "./sky-hopper-mount.ts";
import { circleHitsRect, createWorld, flap, HOPPER_TUNING, stepWorld } from "./sky-hopper-sim.ts";
import { skyHopper } from "./sky-hopper.ts";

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

test("easy tuning matches the spec and a passed pipe scores", () => {
  assert.deepEqual(HOPPER_TUNING.easy, { gap: 190, gravity: 1500, impulse: -420, scroll: 140 });
  assert.equal(circleHitsRect(10, 10, 5, 0, 0, 8, 8), true);
  const world = createWorld({ w: 360, h: 480, timeLimitSeconds: 20 });
  flap(world, HOPPER_TUNING.easy);
  assert.equal(world.vy, -420);
  world.pipes = [{ x: world.x - 80, gapY: 240, scored: false }];
  stepWorld(world, 1 / 60, HOPPER_TUNING.easy, () => 240);
  assert.equal(world.score, 1);
});

test("sky_hopper is a skill registry line with skip always on", async () => {
  const mod = await loadRegisteredGame("sky_hopper");
  assert.equal(mod?.id, "sky_hopper");
  assert.equal(skyHopper.meta.category, "skill");
  assert.equal(skyHopper.defaultConfig.mode, "alwaysWin");
  assert.equal(skyHopper.defaultConfig.showSkipButton, true);
  assert.equal(skyHopper.defaultConfig.timeLimitSeconds, 20);
  assert.equal(skyHopper.defaultConfig.tiers[0]?.minScore, 3);
  const skipField = skyHopper.configSchema.find((field) => field.key === "showSkipButton");
  assert.equal(skipField && skipField.type === "toggle" && skipField.locked, true);
  assert.equal(skyHopper.validate({ ...skyHopper.defaultConfig, showSkipButton: false }).ok, false);
});

test("score tiers use minScore and the merchant fallback reward", () => {
  const config: typeof skyHopper.defaultConfig = {
    ...skyHopper.defaultConfig,
    mode: "scoreTiers",
    fallbackRewardId: "bronze",
    tiers: [{ key: "gold", label: "Gold", weight: 0, minScore: 3, rewardId: "gold_pack" }],
  };
  assert.equal(hopperOutcome(config, 0).outcomeKey, "bronze");
  assert.equal(hopperOutcome(config, 0).result, "lose");
  assert.equal(hopperOutcome(config, 3).outcomeKey, "gold_pack");
  assert.equal(hopperOutcome(config, 3).result, "win");
});

test("reduced motion jumps to the outcome and skip stays on screen", async () => {
  const host = page();
  const events: Array<{ type: string; outcomeKey?: string; score?: number }> = [];
  const instance = skyHopper.mount({
    root: host,
    config: { ...skyHopper.defaultConfig, showSkipButton: false, seed: 1 },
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
  assert.equal(events.some((event) => event.type === "start"), true);
  const done = events.find((event) => event.type === "complete");
  assert.equal(done?.outcomeKey, "win");
  assert.equal(done?.score, 0);
  instance.destroy();
  assert.equal(host.childNodes.length, 0);
});
