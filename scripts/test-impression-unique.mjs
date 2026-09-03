/**
 * SPEC 0.4 (D3/D4): impressions after paint; unique once per shop calendar day.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const src = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "../extensions/popup-embed/assets/popup.js"),
  "utf8",
);

const armStart = src.indexOf("function arm(");
const armEnd = src.indexOf('fetch(proxy + "/campaigns?shop="');
assert.ok(armStart > 0 && armEnd > armStart, "arm() block bounds");
const armBlock = src.slice(armStart, armEnd);
assert.match(armBlock, /function arm\(/);
assert.equal(armBlock.includes('track(campaign.id, "impression")'), false);
assert.equal(armBlock.includes('track(campaign.id, "unique")'), false);
assert.match(src, /document\.body\.appendChild\(overlay\);\s*try \{\s*onPopupPainted\(overlay, campaign\.id\);/s);
assert.match(src, /requestAnimationFrame/);
assert.match(src, /IntersectionObserver/);
assert.match(src, /setTimeout\(fire, 1000\)/);
assert.match(src, /window\.__EMAIL_POPUP_TZ__/);
assert.match(src, /data\.timezone/);
assert.match(src, /shopTz = data\.timezone/);
console.log("pass: source — no arm() impression/unique; track after paint; apply proxy timezone");

const helperStart = src.indexOf("function loadState()");
const helperEnd = src.indexOf("function seenKey(");
assert.ok(helperStart > 0 && helperEnd > helperStart);
const helpers = src.slice(helperStart, helperEnd);

function makeStorage(seed) {
  const store = new Map(seed ? [["__ep_state", seed]] : []);
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
  };
}

function loadHelpers({ tz, now, storage }) {
  const tracks = [];
  const ctx = {
    shopTz: tz,
    STATE_KEY: "__ep_state",
    localStorage: storage,
    Date: class extends Date {
      constructor(...args) {
        if (args.length === 0) super(now);
        else super(...args);
      }
      static now() {
        return now;
      }
    },
    Intl,
    JSON,
    console,
    track(id, event) {
      tracks.push({ campaignId: id, event });
    },
  };
  vm.runInNewContext(helpers + "\nthis.__api = { shouldCountUnique, trackVisible, loadState };", ctx);
  return { tracks, api: ctx.__api, storage };
}

{
  const now = Date.parse("2026-08-31T18:00:00Z");
  const first = loadHelpers({ tz: "America/New_York", now, storage: makeStorage() });
  assert.equal(first.api.shouldCountUnique("camp-1"), true);
  first.api.trackVisible("camp-1");
  assert.deepEqual(
    first.tracks.map((t) => t.event),
    ["impression", "unique"],
  );
  const state = JSON.parse(first.storage.getItem("__ep_state"));
  assert.equal(typeof state.campaigns["camp-1"].lastSeenAt, "number");

  const second = loadHelpers({
    tz: "America/New_York",
    now: now + 60_000,
    storage: makeStorage(first.storage.getItem("__ep_state")),
  });
  assert.equal(second.api.shouldCountUnique("camp-1"), false);
  second.api.trackVisible("camp-1");
  assert.deepEqual(
    second.tracks.map((t) => t.event),
    ["impression"],
  );
  const afterSecond = JSON.parse(second.storage.getItem("__ep_state"));
  assert.ok(afterSecond.campaigns["camp-1"].lastSeenAt > state.campaigns["camp-1"].lastSeenAt);
  console.log("pass: unique once per shop calendar day");
}

{
  const yesterdayNy = Date.parse("2026-08-31T03:00:00Z"); // 11pm Aug 30 in America/New_York
  const todayNy = Date.parse("2026-08-31T12:00:00Z");
  const seeded = JSON.stringify({ campaigns: { "camp-1": { lastSeenAt: yesterdayNy } } });
  const next = loadHelpers({
    tz: "America/New_York",
    now: todayNy,
    storage: makeStorage(seeded),
  });
  assert.equal(next.api.shouldCountUnique("camp-1"), true);
  next.api.trackVisible("camp-1");
  assert.ok(next.tracks.some((t) => t.event === "unique"));
  console.log("pass: unique again after shop-local midnight");
}

{
  const lastSeenUtcSameDay = Date.parse("2026-08-31T06:30:00Z"); // Aug 30 23:30 America/Los_Angeles
  const nowLaMorning = Date.parse("2026-08-31T10:00:00Z"); // Aug 31 03:00 PDT; still Aug 31 UTC
  const seeded = JSON.stringify({ campaigns: { "camp-1": { lastSeenAt: lastSeenUtcSameDay } } });
  const utc = loadHelpers({ tz: "UTC", now: nowLaMorning, storage: makeStorage(seeded) });
  assert.equal(utc.api.shouldCountUnique("camp-1"), false);
  const la = loadHelpers({
    tz: "America/Los_Angeles",
    now: nowLaMorning,
    storage: makeStorage(seeded),
  });
  assert.equal(la.api.shouldCountUnique("camp-1"), true);
  console.log("pass: unique uses shop TZ, not UTC calendar day");
}

{
  const now = Date.parse("2026-08-31T18:00:00Z");
  const invalidTz = loadHelpers({ tz: "Not/A_Zone", now, storage: makeStorage() });
  assert.equal(invalidTz.api.shouldCountUnique("camp-1"), true);
  invalidTz.api.trackVisible("camp-1");
  assert.deepEqual(
    invalidTz.tracks.map((t) => t.event),
    ["impression", "unique"],
  );
  console.log("pass: invalid timezone falls back without throwing");
}

{
  const tracks = [];
  let ioCallback = null;
  const timeouts = [];
  const overlay = { id: "overlay" };
  const now = Date.parse("2026-08-31T18:00:00Z");
  const ctx = {
    shopTz: "UTC",
    STATE_KEY: "__ep_state",
    localStorage: makeStorage(),
    Date: class extends Date {
      constructor(...args) {
        if (args.length === 0) super(now);
        else super(...args);
      }
      static now() {
        return now;
      }
    },
    Intl,
    JSON,
    console,
    requestAnimationFrame(cb) {
      cb();
    },
    setTimeout(fn, ms) {
      timeouts.push({ fn, ms });
      return 1;
    },
    IntersectionObserver: function (cb) {
      ioCallback = cb;
      this.disconnect = function () {};
      this.observe = function () {};
    },
    track(id, event) {
      tracks.push({ campaignId: id, event });
    },
  };
  vm.runInNewContext(helpers + "\nthis.__api = { onPopupPainted };", ctx);
  ctx.__api.onPopupPainted(overlay, "camp-1");
  assert.equal(timeouts.length, 1);
  assert.equal(timeouts[0].ms, 1000);
  assert.equal(typeof ioCallback, "function");
  ioCallback([{ isIntersecting: true }]);
  timeouts[0].fn();
  assert.deepEqual(
    tracks.map((t) => t.event),
    ["impression", "unique"],
  );
  ioCallback([{ isIntersecting: true }]);
  timeouts[0].fn();
  assert.deepEqual(
    tracks.map((t) => t.event),
    ["impression", "unique"],
  );
  console.log("pass: sent flag prevents IO + fail-safe double count");
}

{
  const liquid = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "../extensions/popup-embed/blocks/popup-embed.liquid"),
    "utf8",
  );
  assert.match(liquid, /shop\.iana_timezone/);
  console.log("pass: theme embed exposes shop timezone");
}

console.log("all impression/unique checks passed");
