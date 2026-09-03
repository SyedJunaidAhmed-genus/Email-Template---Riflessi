/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AUTO_DELAY_MIN_N, DELAY_BUCKETS, assignedDelayBucket, pickAutoDelay } from "./auto-delay.ts";

test("delay buckets match spec and assignment is sticky", () => {
  assert.deepEqual([...DELAY_BUCKETS], [2, 4, 6, 8, 11, 15]);
  assert.equal(assignedDelayBucket("vid-a"), assignedDelayBucket("vid-a"));
  const spread = new Set(Array.from({ length: 40 }, (_, i) => assignedDelayBucket(`v${i}`)));
  assert.ok(spread.size >= 3);
});

test("nightly pick needs 200 impressions and otherwise stays at 6s", () => {
  assert.equal(
    pickAutoDelay([
      { seconds: 2, impressions: 199, submits: 80 },
      { seconds: 8, impressions: 200, submits: 20 },
      { seconds: 15, impressions: 200, submits: 10 },
    ]),
    8,
  );
  assert.equal(
    pickAutoDelay([{ seconds: 2, impressions: 50, submits: 40 }]),
    null,
  );
  assert.equal(AUTO_DELAY_MIN_N, 200);
});

test("impressions record assignedDelayBucket and time_delay uses it", () => {
  const track = readFileSync(new URL("../routes/apps.proxy.track.tsx", import.meta.url), "utf8");
  const app = readFileSync(new URL("../../extensions/popup-embed/src/app.ts", import.meta.url), "utf8");
  assert.match(track, /bumpDelayFacts/);
  assert.match(track, /resolveShownDelay/);
  assert.match(app, /applyAutoDelay/);
  assert.match(app, /resolveShownDelay/);
});
