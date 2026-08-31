/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EVENT_BATCH_SIZE, createEventBatcher, sendTrackPayload, storefrontGameTrack, type TrackEvent } from "./events.ts";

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

test("sendTrackPayload posts vid and events to the track proxy", () => {
  const calls: Array<{ url: string; body: string }> = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: { body?: string }) => {
    calls.push({ url: String(url), body: String(init?.body || "") });
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  try {
    sendTrackPayload({
      proxy: "/apps/capture",
      shop: "x.myshopify.com",
      vid: "vid-1",
      device: "mobile",
      visitorType: "new",
      events: [{ t: 1, campaignId: "c1", event: "holdout_session", payload: {} }],
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/track\?shop=x\.myshopify\.com/);
  assert.match(calls[0].body, /holdout_session/);
  assert.match(calls[0].body, /vid-1/);
  assert.match(calls[0].body, /"device":"mobile"/);
  assert.match(calls[0].body, /"visitorType":"new"/);
});

test("game start and complete payloads carry gameId for analytics", () => {
  assert.deepEqual(storefrontGameTrack("scratch_card", "start"), {
    event: "game_start",
    payload: { gameId: "scratch_card" },
  });
  const done = storefrontGameTrack("scratch_card", "complete", {
    result: "win",
    score: 2,
    outcomeKey: "win",
    durationMs: 1400,
  });
  assert.equal(done.event, "game_complete");
  assert.equal(done.payload.gameId, "scratch_card");
  assert.equal(done.payload.result, "win");
  assert.equal(done.payload.score, 2);
  assert.equal(done.payload.durationMs, 1400);
});
