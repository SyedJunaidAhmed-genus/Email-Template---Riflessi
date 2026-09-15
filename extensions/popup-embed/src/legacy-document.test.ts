/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignToDocument, documentForCampaign } from "./legacy-document.ts";

test("without a variant document the storefront builds a capture-only fallback", () => {
  const doc = documentForCampaign({ id: "c1", name: "Welcome", config: { headline: "Join" } }, "v1");
  assert.equal(doc?.steps.length, 1);
  assert.equal(doc?.steps[0]?.type, "capture_email");
});

test("assigned variant document is what visitors see, including quiz and game steps", () => {
  const fallback = campaignToDocument({ id: "c1", name: "Welcome", config: { headline: "Join" } });
  assert.ok(fallback);
  const designed = {
    ...fallback,
    id: "v1",
    steps: [
      {
        id: "s_game",
        type: "game" as const,
        name: "Game",
        content: {
          id: "g1",
          type: "game" as const,
          props: { gameId: "spin_wheel", config: {} },
          style: {},
        },
      },
      {
        id: "s_question",
        type: "question" as const,
        name: "Question",
        content: {
          id: "q1",
          type: "choice_group" as const,
          props: { questionKey: "skin_type", questionText: "Skin type?", multiSelect: false },
          style: {},
          children: [
            { id: "a", type: "choice" as const, props: { label: "Dry", value: "dry" }, style: {} },
            { id: "b", type: "choice" as const, props: { label: "Oily", value: "oily" }, style: {} },
          ],
        },
      },
      fallback.steps[0],
    ],
  };
  const doc = documentForCampaign(
    {
      id: "c1",
      config: { headline: "Join" },
      variants: [
        { id: "v1", weight: 50, document: designed },
        { id: "v2", weight: 50, document: fallback },
      ],
    },
    "v1",
  );
  assert.equal(doc?.id, "v1");
  assert.equal(doc?.steps[0]?.type, "game");
  assert.equal(doc?.steps[1]?.type, "question");
  assert.equal(doc?.steps[2]?.type, "capture_email");
});
