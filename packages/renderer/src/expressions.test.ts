/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { interpolateExpressions } from "./expressions.ts";

test("interpolateExpressions replaces mustache keys when enabled", () => {
  assert.equal(interpolateExpressions("You won {{prize}}", true, { prize: "20% OFF" }), "You won 20% OFF");
  assert.equal(interpolateExpressions("Hi {{ prize }}", true, { prize: "VIP" }), "Hi VIP");
  assert.equal(interpolateExpressions("{{missing}}", true, {}), "");
  assert.equal(interpolateExpressions("You won {{prize}}", false, { prize: "20% OFF" }), "You won {{prize}}");
});
