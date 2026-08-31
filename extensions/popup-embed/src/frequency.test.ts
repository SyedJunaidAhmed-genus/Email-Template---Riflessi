/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  frequencyBlocksShow,
  markSessionShown,
  parseFrequency,
  sessionAlreadyShown,
} from "./frequency.ts";

const state = { sessionStart: 1000, lastPopupAt: null as number | null, lastClosedAt: null as number | null };

test("defaults are 5 and 1 days and preload off", () => {
  assert.deepEqual(parseFrequency({}), {
    reshowAfterCloseDays: 5,
    suppressIfAnyPopupSeenDays: 1,
    preloadImages: false,
  });
  assert.equal(parseFrequency({}, 7).reshowAfterCloseDays, 7);
});

test("does not show again this session or after convert", () => {
  assert.equal(
    frequencyBlocksShow({
      now: 2000,
      frequency: parseFrequency({}),
      state,
      campaign: {},
      sessionShown: true,
    }),
    true,
  );
  assert.equal(
    frequencyBlocksShow({
      now: 2000,
      frequency: parseFrequency({}),
      state,
      campaign: { converted: true },
    }),
    true,
  );
});

test("cross-campaign budget uses lastPopupAt", () => {
  const day = 86400000;
  assert.equal(
    frequencyBlocksShow({
      now: 1000 + day * 0.5,
      frequency: parseFrequency({ suppressIfAnyPopupSeenDays: 1 }),
      state: { ...state, lastPopupAt: 1000 },
      campaign: {},
    }),
    true,
  );
  assert.equal(
    frequencyBlocksShow({
      now: 1000 + day * 2,
      frequency: parseFrequency({ suppressIfAnyPopupSeenDays: 1 }),
      state: { ...state, lastPopupAt: 1000 },
      campaign: {},
    }),
    false,
  );
});

test("reshow after close is per campaign lastClosedAt", () => {
  const day = 86400000;
  assert.equal(
    frequencyBlocksShow({
      now: 1000 + day * 2,
      frequency: parseFrequency({ reshowAfterCloseDays: 5 }),
      state,
      campaign: { lastClosedAt: 1000 },
    }),
    true,
  );
  assert.equal(
    frequencyBlocksShow({
      now: 1000 + day * 6,
      frequency: parseFrequency({ reshowAfterCloseDays: 5 }),
      state,
      campaign: { lastClosedAt: 1000 },
    }),
    false,
  );
});

test("session storage records which campaigns already showed", () => {
  const store: Record<string, string> = {};
  const storage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      for (const key of Object.keys(store)) delete store[key];
    },
    key: () => null,
    length: 0,
  } as Storage;
  assert.equal(sessionAlreadyShown(storage, "c1"), false);
  markSessionShown(storage, "c1");
  assert.equal(sessionAlreadyShown(storage, "c1"), true);
  assert.equal(sessionAlreadyShown(storage, "c2"), false);
});

test("never within 2 seconds of a previous close", () => {
  assert.equal(
    frequencyBlocksShow({
      now: 2500,
      frequency: parseFrequency({}),
      state: { ...state, lastClosedAt: 1000 },
      campaign: {},
    }),
    true,
  );
  assert.equal(
    frequencyBlocksShow({
      now: 4000,
      frequency: parseFrequency({}),
      state: { ...state, lastClosedAt: 1000 },
      campaign: {},
    }),
    false,
  );
});
