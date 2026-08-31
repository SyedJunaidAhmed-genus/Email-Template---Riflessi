/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EVENT_BATCH_SIZE, createEventBatcher, type TrackEvent } from "./events.ts";

test("flushes after 8 events without waiting", () => {
  const flushed: TrackEvent[][] = [];
  const timers: number[] = [];
  const batcher = createEventBatcher({
    flush: (events) => flushed.push(events),
    now: () => 10,
    timers: {
      setTimeout: (fn) => {
        timers.push(1);
        void fn;
        return 1;
      },
      clearTimeout: () => {},
    },
  });
  for (let i = 0; i < EVENT_BATCH_SIZE; i += 1) {
    batcher.enqueue({ campaignId: "c", event: "impression" });
  }
  assert.equal(flushed.length, 1);
  assert.equal(flushed[0].length, 8);
  assert.equal(flushed[0][0].t, 10);
});

test("flushes on the timer when the batch is smaller than 8", () => {
  let pending: (() => void) | undefined;
  const flushed: TrackEvent[][] = [];
  const batcher = createEventBatcher({
    flush: (events) => flushed.push(events),
    timers: {
      setTimeout: (fn) => {
        pending = fn;
        return 7;
      },
      clearTimeout: () => {
        pending = undefined;
      },
    },
  });
  batcher.enqueue({ campaignId: "c", event: "close" });
  assert.equal(flushed.length, 0);
  pending?.();
  assert.equal(flushed.length, 1);
  assert.equal(flushed[0][0].event, "close");
});

test("drain sends leftover events (hidden tab)", () => {
  const flushed: TrackEvent[][] = [];
  const batcher = createEventBatcher({
    flush: (events) => flushed.push(events),
    timers: {
      setTimeout: () => 1,
      clearTimeout: () => {},
    },
  });
  batcher.enqueue({ campaignId: "c", event: "unique" });
  batcher.drain();
  assert.equal(flushed[0][0].event, "unique");
  batcher.drain();
  assert.equal(flushed.length, 1);
});
