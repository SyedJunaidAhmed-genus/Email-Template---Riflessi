/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { starterPopupDocument } from "./editor-document.ts";
import {
  buildFunnel,
  funnelCsv,
  funnelStepsFromDocument,
  largestDrop,
} from "./funnel.ts";

test("funnelStepsFromDocument keeps document order and skips the floating button", () => {
  const doc = starterPopupDocument("v1", "Email");
  doc.steps = [
    { id: "s_float", type: "floating_button", name: "Fab", content: doc.steps[0]!.content },
    { id: "s_game", type: "game", name: "Play", content: doc.steps[0]!.content },
    { id: "s_email", type: "capture_email", name: "Email", content: doc.steps[0]!.content },
    { id: "s_phone", type: "capture_phone", name: "Phone", content: doc.steps[0]!.content },
    { id: "s_reward", type: "reward", name: "Reward", content: doc.steps[0]!.content },
  ];
  assert.deepEqual(
    funnelStepsFromDocument(doc).map((row) => row.id),
    ["s_game", "s_email", "s_phone", "s_reward"],
  );
});

test("funnel hops match SPEC 15.5 counts, conversion, and the largest drop", () => {
  const hops = buildFunnel({
    impressions: 12480,
    gameStarts: 9210,
    gameCompletes: 8455,
    steps: [
      { id: "g", type: "game", name: "Play" },
      { id: "e", type: "capture_email", name: "Email" },
      { id: "p", type: "capture_phone", name: "Phone" },
      { id: "r", type: "reward", name: "Reward" },
    ],
    stepFacts: {
      e: { views: 8455, advances: 3102 },
      p: { views: 3102, advances: 1455 },
      r: { views: 3102, advances: 0 },
    },
  });
  assert.equal(hops[0]?.label, "Impression");
  assert.equal(hops[0]?.count, 12480);
  assert.equal(hops[0]?.rate, 1);
  assert.equal(hops[1]?.label, "Game start");
  assert.ok(Math.abs((hops[1]?.rate ?? 0) - 9210 / 12480) < 1e-9);
  assert.ok(Math.abs((hops[1]?.dropOff ?? 0) - (1 - 9210 / 12480)) < 1e-9);
  assert.equal(hops[2]?.label, "Game complete");
  assert.equal(hops[2]?.rateOf, "starts");
  assert.ok(Math.abs((hops[2]?.rate ?? 0) - 8455 / 9210) < 1e-9);
  assert.equal(hops[3]?.label, "Email step");
  assert.equal(hops[3]?.dropOff, 0);
  assert.equal(hops[4]?.label, "Email submit");
  assert.ok(Math.abs((hops[4]?.rate ?? 0) - 3102 / 8455) < 1e-9);
  assert.equal(hops[5]?.label, "Phone step");
  assert.equal(hops[6]?.label, "Phone submit");
  assert.ok(Math.abs((hops[6]?.dropOff ?? 0) - (1 - 1455 / 3102)) < 1e-9);
  assert.equal(hops[7]?.label, "Reward shown");
  assert.equal(hops[7]?.count, 3102);

  const drop = largestDrop(hops);
  assert.equal(drop?.key, "e:submit");
  assert.ok(Math.abs((drop?.dropOff ?? 0) - (1 - 3102 / 8455)) < 1e-9);

  const csv = funnelCsv(hops);
  assert.match(csv, /Hop,Count,Rate,Rate of,Drop-off/);
  assert.match(csv, /Phone submit/);
});

test("funnel without a game starts at email after impressions", () => {
  const hops = buildFunnel({
    impressions: 100,
    gameStarts: 0,
    gameCompletes: 0,
    steps: [{ id: "e", type: "capture_email", name: "Email" }],
    stepFacts: { e: { views: 80, advances: 20 } },
  });
  assert.equal(hops.map((row) => row.label).join(","), "Impression,Email step,Email submit");
  assert.equal(largestDrop(hops)?.label, "Email submit");
});

test("funnel report does not scan subscribers or documents", () => {
  const route = readFileSync(new URL("../routes/app.reports.funnel.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(route, /subscribers/);
  assert.doesNotMatch(route, /attributed_orders/);
  assert.match(route, /funnel_steps/);
  assert.match(route, /daily_step_facts|loadStepFacts/);
  assert.match(route, /variantsMatchingFilters/);
  assert.match(route, /hasDimensionFilters/);
  assert.match(route, /games=\{data\.gameOptions\}/);
  assert.doesNotMatch(route, /games=\{\[\]\}/);
  const track = readFileSync(new URL("../routes/apps.proxy.track.tsx", import.meta.url), "utf8");
  const capture = readFileSync(new URL("../routes/apps.proxy.capture.tsx", import.meta.url), "utf8");
  const embed = readFileSync(new URL("../../extensions/popup-embed/src/app.ts", import.meta.url), "utf8");
  assert.match(track, /bumpStepFacts/);
  assert.match(track, /bumpStepSliceFacts/);
  assert.match(capture, /bumpStepFacts/);
  assert.match(capture, /bumpStepSliceFacts/);
  assert.match(embed, /step_view/);
  assert.match(embed, /step_advance/);
});
