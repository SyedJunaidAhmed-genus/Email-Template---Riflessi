/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  matchRewardByRef,
  pickCaptureRewardId,
  previewExpressionValues,
  prizeLabelFromDocument,
  sliceRewardIdFromDocument,
} from "./game-reward.ts";

test("prize label uses the highest-weight slice", () => {
  const gameDoc = {
    version: 2 as const,
    id: "v1",
    name: "Classic",
    theme: { colors: {}, fonts: {}, textStyles: {}, radii: {} },
    shell: { id: "shell", type: "container" as const, props: {}, style: {} },
    steps: [
      {
        id: "s_game",
        type: "game" as const,
        name: "Wheel",
        content: {
          id: "g",
          type: "game" as const,
          props: {
            gameId: "spin_wheel",
            config: {
              slices: [
                { key: "s1", label: "BOGO", weight: 0 },
                { key: "s2", label: "20% OFF", weight: 100, rewardId: "20%" },
              ],
            },
          },
          style: {},
        },
      },
    ],
    settings: {},
  };
  assert.equal(prizeLabelFromDocument(gameDoc as never), "20% OFF");
  assert.equal(prizeLabelFromDocument(gameDoc as never, "s1"), "BOGO");
  assert.equal(sliceRewardIdFromDocument(gameDoc as never, "s2"), "20%");
  assert.equal(previewExpressionValues(gameDoc as never).prize, "20% OFF");
});

test("pickCaptureRewardId matches slice id, name, then percent, then campaign", () => {
  const rewards = [
    { id: "r-campaign", name: "Welcome 10", kind: "percentage" as const, value: 10 },
    { id: "r-20", name: "Spring 20", kind: "percentage" as const, value: 20 },
  ];
  assert.equal(matchRewardByRef(rewards, "r-20"), "r-20");
  assert.equal(matchRewardByRef(rewards, "spring 20"), "r-20");
  assert.equal(matchRewardByRef(rewards, "20%"), "r-20");
  assert.equal(pickCaptureRewardId(rewards, "20%", "r-campaign"), "r-20");
  assert.equal(pickCaptureRewardId(rewards, "", "r-campaign"), "r-campaign");
  assert.equal(pickCaptureRewardId(rewards, "nope", "r-campaign"), "r-campaign");
});
