/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAPTURE_SHOP,
  CAPTURE_VISITOR,
  MemoryRateLimiter,
  TRACK_VISITOR,
  clientIp,
  shopKey,
  visitorKey,
} from "./rate-limit.ts";

test("allows up to the max then denies inside the window", () => {
  let now = 1_000;
  const limiter = new MemoryRateLimiter(() => now);
  assert.equal(limiter.allow("k", 2, 60_000), true);
  assert.equal(limiter.allow("k", 2, 60_000), true);
  assert.equal(limiter.allow("k", 2, 60_000), false);
});

test("the window rolling off frees a slot", () => {
  let now = 10_000;
  const limiter = new MemoryRateLimiter(() => now);
  assert.equal(limiter.allow("k", 1, 60_000), true);
  assert.equal(limiter.allow("k", 1, 60_000), false);
  now = 10_000 + 60_000;
  assert.equal(limiter.allow("k", 1, 60_000), true);
});

test("keys do not share a budget", () => {
  const limiter = new MemoryRateLimiter(() => 1);
  assert.equal(limiter.allow("a", 1, 60_000), true);
  assert.equal(limiter.allow("b", 1, 60_000), true);
  assert.equal(limiter.allow("a", 1, 60_000), false);
});

test("capture visitor cap is 5 per hour", () => {
  let now = 0;
  const limiter = new MemoryRateLimiter(() => now);
  const key = visitorKey("shop", "capture", "vid-1", "1.1.1.1");
  for (let i = 0; i < CAPTURE_VISITOR.max; i += 1) {
    assert.equal(limiter.allow(key, CAPTURE_VISITOR.max, CAPTURE_VISITOR.windowMs), true);
  }
  assert.equal(limiter.allow(key, CAPTURE_VISITOR.max, CAPTURE_VISITOR.windowMs), false);
  now = CAPTURE_VISITOR.windowMs;
  assert.equal(limiter.allow(key, CAPTURE_VISITOR.max, CAPTURE_VISITOR.windowMs), true);
});

test("capture shop cap is 300 per minute", () => {
  const limiter = new MemoryRateLimiter(() => 0);
  const key = shopKey("shop", "capture");
  for (let i = 0; i < CAPTURE_SHOP.max; i += 1) {
    assert.equal(limiter.allow(key, CAPTURE_SHOP.max, CAPTURE_SHOP.windowMs), true);
  }
  assert.equal(limiter.allow(key, CAPTURE_SHOP.max, CAPTURE_SHOP.windowMs), false);
});

test("track visitor cap is 60 per minute", () => {
  const limiter = new MemoryRateLimiter(() => 0);
  const key = visitorKey("shop", "track", "vid-1", "1.1.1.1");
  for (let i = 0; i < TRACK_VISITOR.max; i += 1) {
    assert.equal(limiter.allow(key, TRACK_VISITOR.max, TRACK_VISITOR.windowMs), true);
  }
  assert.equal(limiter.allow(key, TRACK_VISITOR.max, TRACK_VISITOR.windowMs), false);
});

test("missing vid falls back to IP so the visitor cap still applies", () => {
  const limiter = new MemoryRateLimiter(() => 0);
  const key = visitorKey("shop", "capture", "", "9.9.9.9");
  for (let i = 0; i < CAPTURE_VISITOR.max; i += 1) {
    assert.equal(limiter.allow(key, CAPTURE_VISITOR.max, CAPTURE_VISITOR.windowMs), true);
  }
  assert.equal(limiter.allow(key, CAPTURE_VISITOR.max, CAPTURE_VISITOR.windowMs), false);
});

test("allowAll consumes nothing when any rule would deny", () => {
  const limiter = new MemoryRateLimiter(() => 0);
  limiter.allow("shop", 1, 60_000);
  const ok = limiter.allowAll([
    { key: "shop", max: 1, windowMs: 60_000 },
    { key: "vid", max: 5, windowMs: 60_000 },
  ]);
  assert.equal(ok, false);
  assert.equal(limiter.allow("vid", 5, 60_000), true);
});

test("clientIp reads the first x-forwarded-for hop", () => {
  const request = new Request("https://example.com", {
    headers: { "x-forwarded-for": " 10.0.0.1, 10.0.0.2" },
  });
  assert.equal(clientIp(request), "10.0.0.1");
});
