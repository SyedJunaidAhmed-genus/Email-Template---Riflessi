/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { editorGame, mergeGameConfig, setConfigKey, setConfigPath } from "./editor-config.ts";
import { spinWheel } from "./spin-wheel.ts";

test("editorGame returns registered games from id only", () => {
  assert.equal(editorGame("spin_wheel")?.id, "spin_wheel");
  assert.equal(editorGame("mystery_box")?.id, "mystery_box");
  assert.equal(editorGame("pick_a_card")?.id, "pick_a_card");
  assert.equal(editorGame("scratch_card")?.id, "scratch_card");
  assert.equal(editorGame("plinko")?.id, "plinko");
  assert.equal(editorGame("sky_hopper")?.id, "sky_hopper");
  assert.equal(editorGame("slingshot_smash")?.id, "slingshot_smash");
  assert.equal(editorGame("slot_machine"), null);
});

test("every spin_wheel schema key can be written without hard-coding the form", () => {
  let config = mergeGameConfig(spinWheel.defaultConfig, {});
  for (const field of spinWheel.configSchema) {
    if (field.type === "group" || field.type === "outcome_list") continue;
    if (field.type === "toggle") config = setConfigKey(config, field.key, true);
    else if (field.type === "number") config = setConfigKey(config, field.key, field.min ?? 0);
    else if (field.type === "select") config = setConfigKey(config, field.key, field.options[0]?.value);
    else config = setConfigKey(config, field.key, "x");
    assert.equal(field.key in config, true, field.key);
  }
  config = setConfigKey(config, "buttonLabel", "SPIN TO WIN");
  config = setConfigKey(config, "allowSecondSpin", false);
  assert.equal(spinWheel.validate(config as typeof spinWheel.defaultConfig).ok, true);
});

test("setConfigPath writes grouped fields", () => {
  const next = setConfigPath({ pack: { a: 1 } }, ["pack", "a"], 2);
  assert.equal((next.pack as { a: number }).a, 2);
});
