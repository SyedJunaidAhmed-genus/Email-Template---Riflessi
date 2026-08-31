/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STATE_KEY,
  VID_KEY,
  campaignWasSeen,
  loadVisitor,
  newVisitorId,
  patchCampaign,
  resetIdentityMemory,
  shouldCountUnique,
  shopCalendarDay,
  type IdentityHost,
  visitorTypeFromState,
} from "./identity.ts";

function memoryHost(seed: Record<string, string> = {}): IdentityHost & { store: Record<string, string>; cookies: Record<string, string> } {
  const store = { ...seed };
  const cookies: Record<string, string> = {};
  let now = 1_000;
  return {
    store,
    cookies,
    now: () => now,
    getLocal: (key) => store[key] ?? null,
    setLocal: (key, value) => {
      store[key] = value;
    },
    getCookie: (name) => cookies[name],
    setCookie: (name, value) => {
      cookies[name] = value;
    },
  };
}

test("creates a uuid and writes localStorage plus cookie", () => {
  resetIdentityMemory();
  const host = memoryHost();
  const state = loadVisitor(host);
  assert.match(state.vid, /^[0-9a-f-]{36}$/i);
  assert.equal(host.store[VID_KEY], state.vid);
  assert.equal(host.cookies[VID_KEY], state.vid);
  assert.equal(typeof state.firstSeen, "number");
});

test("reuses localStorage vid on the next load", () => {
  resetIdentityMemory();
  const host = memoryHost({ [VID_KEY]: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" });
  const state = loadVisitor(host);
  assert.equal(state.vid, "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
});

test("falls back to cookie when localStorage is empty", () => {
  resetIdentityMemory();
  const host = memoryHost();
  host.cookies[VID_KEY] = "11111111-2222-4333-8444-555555555555";
  const state = loadVisitor(host);
  assert.equal(state.vid, "11111111-2222-4333-8444-555555555555");
});

test("storage throws are treated as a new in-memory visitor", () => {
  resetIdentityMemory();
  const host: IdentityHost = {
    now: () => 5,
    getLocal: () => {
      throw new Error("blocked");
    },
    setLocal: () => {
      throw new Error("blocked");
    },
    getCookie: () => {
      throw new Error("blocked");
    },
    setCookie: () => {
      throw new Error("blocked");
    },
  };
  const first = loadVisitor(host);
  const second = loadVisitor(host);
  assert.equal(first.vid, second.vid);
  assert.equal(first.firstSeen, 5);
});

test("campaign frequency uses lastClosedAt from __ep_state", () => {
  const state = {
    vid: "v",
    firstSeen: 0,
    sessionStart: 0,
    lastPopupAt: 1000,
    lastClosedAt: null,
    campaigns: { c1: { lastClosedAt: 1000 } },
    subscribed: false,
  };
  assert.equal(campaignWasSeen(state, "c1", 7, 1000 + 2 * 86400000), true);
  assert.equal(campaignWasSeen(state, "c1", 7, 1000 + 8 * 86400000), false);
  assert.equal(campaignWasSeen(state, "other", 7, 1000), false);
});

test("patchCampaign persists campaign fields on __ep_state", () => {
  resetIdentityMemory();
  const host = memoryHost();
  patchCampaign(
    "c1",
    { lastSeenAt: 42, converted: true, lastClosedAt: 42 },
    { lastPopupAt: 42, lastClosedAt: 42 },
    host,
  );
  const parsed = JSON.parse(host.store[STATE_KEY]) as {
    lastPopupAt: number;
    lastClosedAt: number;
    campaigns: { c1: { lastSeenAt: number; lastClosedAt: number } };
  };
  assert.equal(parsed.campaigns.c1.lastSeenAt, 42);
  assert.equal(parsed.campaigns.c1.lastClosedAt, 42);
  assert.equal(parsed.lastPopupAt, 42);
  assert.equal(parsed.lastClosedAt, 42);
});

test("newVisitorId returns a string even without crypto.randomUUID", () => {
  assert.match(newVisitorId(), /^[0-9a-f-]{36}$/i);
});

test("unique counts once per shop-local day, not every page load", () => {
  const tz = "America/New_York";
  assert.equal(shouldCountUnique(undefined, Date.parse("2026-08-31T12:00:00.000Z"), tz), true);
  const morning = Date.parse("2026-08-31T08:00:00.000Z");
  const laterSameDay = Date.parse("2026-08-31T20:00:00.000Z");
  assert.equal(shouldCountUnique(morning, laterSameDay, tz), false);
  const nextDay = Date.parse("2026-09-01T08:00:00.000Z");
  assert.equal(shouldCountUnique(morning, nextDay, tz), true);
});

test("visitor type is new on first session and returning after firstSeen", () => {
  assert.equal(visitorTypeFromState({ firstSeen: 10, sessionStart: 10 }), "new");
  assert.equal(visitorTypeFromState({ firstSeen: 10, sessionStart: 20 }), "returning");
});

test("invalid shop timezone falls back to UTC day", () => {
  assert.equal(shopCalendarDay(Date.parse("2026-08-31T01:00:00.000Z"), "not/a/zone"), "2026-08-31");
});
