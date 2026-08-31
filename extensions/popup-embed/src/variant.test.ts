/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bucket10000 } from "./hash.ts";
import { assignVariant, normalizeVariants } from "./variant.ts";

test("missing variants collapse to a single 100% arm using the campaign id", () => {
  assert.deepEqual(normalizeVariants("camp-1", undefined), [{ id: "camp-1", weight: 100 }]);
  assert.equal(
    assignVariant({ vid: "v1", campaignId: "camp-1" }),
    "camp-1",
  );
});

test("traffic_weight is accepted and variants are walked in id order", () => {
  const variants = [
    { id: "b", traffic_weight: 50 },
    { id: "a", traffic_weight: 50 },
  ];
  const bucket = bucket10000("visitor:c1:v");
  const expected = bucket < 5000 ? "a" : "b";
  assert.equal(
    assignVariant({ vid: "visitor", campaignId: "c1", variants }),
    expected,
  );
});

test("variants are sticky when the stored arm is still in the list", () => {
  const variants = [
    { id: "b", weight: 50 },
    { id: "a", weight: 50 },
  ];
  const first = assignVariant({ vid: "visitor", campaignId: "c1", variants });
  const again = assignVariant({
    vid: "visitor",
    campaignId: "c1",
    variants,
    existing: first,
  });
  assert.equal(again, first);
  assert.equal(
    assignVariant({
      vid: "other",
      campaignId: "c1",
      variants,
      existing: "a",
    }),
    "a",
  );
});

test("a stored arm that left the list is reassigned", () => {
  const next = assignVariant({
    vid: "visitor",
    campaignId: "c1",
    variants: [{ id: "only", weight: 100 }],
    existing: "gone",
  });
  assert.equal(next, "only");
});

test("the same visitor and campaign always land on the same variant", () => {
  const variants = [
    { id: "a", weight: 10 },
    { id: "b", weight: 90 },
  ];
  const a = assignVariant({ vid: "same", campaignId: "camp", variants });
  const b = assignVariant({ vid: "same", campaignId: "camp", variants });
  assert.equal(a, b);
});
