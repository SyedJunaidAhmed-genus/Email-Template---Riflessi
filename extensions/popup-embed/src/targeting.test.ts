/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultTargeting,
  globMatch,
  hourInZone,
  matchesTargeting,
  parseTargeting,
  targetingAllowsShow,
  TARGETING_OPS,
} from "./targeting.ts";

const base = {
  path: "/products/hat",
  pageType: "product",
  referrerDomain: "google.com",
  search: "?utm_source=ig",
  country: "US",
  cartTotal: 40,
  hour: 10,
  loggedIn: false,
};

test("every 12.3 targeting op is in the builder list", () => {
  assert.deepEqual(TARGETING_OPS, [
    "path_matches",
    "page_type",
    "referrer_domain",
    "utm",
    "country",
    "cart_total",
    "time_window",
    "logged_in",
  ]);
});

test("empty all or any lists show the popup", () => {
  assert.equal(matchesTargeting(defaultTargeting(), base), true);
  assert.equal(matchesTargeting({ op: "or", any: [] }, base), true);
});

test("all requires every rule; any requires one", () => {
  const path = { op: "path_matches" as const, pattern: "/products/*" };
  const country = { op: "country" as const, in: ["CA"] };
  assert.equal(matchesTargeting({ op: "and", all: [path, country] }, base), false);
  assert.equal(matchesTargeting({ op: "or", any: [path, country] }, base), true);
  assert.equal(globMatch("/products/hat", "/products/*"), true);
  assert.equal(globMatch("/collections/all", "/products/*"), false);
});

test("utm, cart, logged in, and overnight time windows", () => {
  assert.equal(
    matchesTargeting({ op: "and", all: [{ op: "utm", key: "utm_source", value: "ig" }] }, base),
    true,
  );
  assert.equal(
    matchesTargeting({ op: "and", all: [{ op: "cart_total", comparator: "gte", amount: 50 }] }, base),
    false,
  );
  assert.equal(
    matchesTargeting({ op: "and", all: [{ op: "logged_in" }] }, { ...base, loggedIn: true }),
    true,
  );
  assert.equal(
    matchesTargeting({ op: "and", all: [{ op: "time_window", startHour: 22, endHour: 6 }] }, { ...base, hour: 23 }),
    true,
  );
  assert.equal(
    matchesTargeting({ op: "and", all: [{ op: "time_window", startHour: 22, endHour: 6 }] }, { ...base, hour: 10 }),
    false,
  );
});

test("parse wrapping a single rule stays one level deep", () => {
  const parsed = parseTargeting({ op: "path_matches", pattern: "/sale" });
  assert.equal(parsed.op, "and");
  if (parsed.op === "and") assert.equal(parsed.all[0]?.op, "path_matches");
});

test("hourInZone is a clock hour", () => {
  const hour = hourInZone(Date.parse("2026-01-01T15:00:00Z"), "UTC");
  assert.equal(hour, 15);
});

test("targetingAllowsShow fails closed when evaluation throws", () => {
  const broken = {
    path: "/x",
    pageType: "",
    referrerDomain: "",
    search: "",
    country: "US",
    cartTotal: 0,
    hour: 0,
    loggedIn: false,
  };
  Object.defineProperty(broken, "path", {
    get() {
      throw new Error("boom");
    },
  });
  assert.equal(targetingAllowsShow({ op: "and", all: [{ op: "path_matches", pattern: "/*" }] }, broken), false);
  assert.equal(targetingAllowsShow({ op: "and", all: [] }, base), true);
});
