/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GAME_IDS, gameChunkSrc, isGameId } from "./ids.ts";
import { GAME_REGISTRY, loadRegisteredGame } from "./registry.ts";
import { resolveOutcome } from "./resolve-outcome.ts";
import { spinWheel } from "./spin-wheel.ts";

test("registry lists spin_wheel as a lazy loader", async () => {
  assert.equal(typeof GAME_REGISTRY.spin_wheel, "function");
  const mod = await loadRegisteredGame("spin_wheel");
  assert.equal(mod?.id, "spin_wheel");
  assert.equal(mod?.meta.category, "reveal");
  assert.ok(Array.isArray(mod?.configSchema));
});

test("unknown game ids do not load", async () => {
  assert.equal(await loadRegisteredGame("not_a_game"), null);
  assert.equal(isGameId("spin_wheel"), true);
  assert.equal(isGameId("slot_machine"), false);
  assert.ok(GAME_IDS.includes("mystery_box"));
  assert.ok(GAME_IDS.includes("pick_a_card"));
  assert.ok(GAME_IDS.includes("scratch_card"));
  assert.ok(GAME_IDS.includes("plinko"));
  assert.ok(GAME_IDS.includes("sky_hopper"));
  assert.ok(GAME_IDS.includes("slingshot_smash"));
  assert.equal(typeof GAME_REGISTRY.pick_a_card, "function");
  assert.equal(typeof GAME_REGISTRY.scratch_card, "function");
  assert.equal(typeof GAME_REGISTRY.plinko, "function");
  assert.equal(typeof GAME_REGISTRY.sky_hopper, "function");
  assert.equal(typeof GAME_REGISTRY.slingshot_smash, "function");
});

test("spin_wheel default config is a guaranteed win", () => {
  const cfg = spinWheel.defaultConfig;
  assert.equal(cfg.slices[0]?.weight, 100);
  assert.ok(cfg.slices.slice(1).every((s) => s.weight === 0));
  assert.equal(spinWheel.validate(cfg).ok, true);
  const hex = JSON.stringify(cfg);
  assert.equal(/#[0-9a-fA-F]{3,8}/.test(hex), false);
});

test("resolveOutcome always mode", () => {
  assert.deepEqual(resolveOutcome({ mode: "always", outcomeKey: "win" }), {
    outcomeKey: "win",
    result: "win",
  });
});

test("resolveOutcome weighted is deterministic with a seed", () => {
  const config = {
    mode: "weighted" as const,
    outcomes: [
      { key: "a", weight: 100 },
      { key: "b", weight: 0 },
    ],
  };
  assert.equal(resolveOutcome(config, { seed: 1 }).outcomeKey, "a");
  assert.equal(resolveOutcome(config, { seed: 99 }).outcomeKey, "a");
});

test("resolveOutcome tiers use fallback below the lowest minScore", () => {
  const config = {
    mode: "tiers" as const,
    tiers: [{ minScore: 10, key: "gold" }],
    fallbackKey: "bronze",
  };
  assert.deepEqual(resolveOutcome(config, { score: 10 }), { outcomeKey: "gold", result: "win" });
  assert.deepEqual(resolveOutcome(config, { score: 0 }), { outcomeKey: "bronze", result: "lose" });
});

test("game chunk URL is derived from app.js without bundling the game", () => {
  assert.equal(
    gameChunkSrc("https://cdn.example/assets/app.js?v=1", "spin_wheel"),
    "https://cdn.example/assets/ep-game-spin_wheel.js?v=1",
  );
});
