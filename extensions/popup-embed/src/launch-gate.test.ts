/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFrequency } from "./frequency.ts";
import { shouldDecideHoldout } from "./launch-gate.ts";
import { readPageContext } from "./page-context.ts";
import { targetingNeedsCart } from "./targeting.ts";
import type { WindowGlobals } from "./globals.ts";

const ctx = {
  path: "/about",
  pageType: "page",
  referrerDomain: "",
  search: "",
  country: "US",
  cartTotal: 0,
  hour: 10,
  loggedIn: false,
};

const state = { sessionStart: 1, lastPopupAt: null as number | null, lastClosedAt: null as number | null };

test("a targeting miss never reaches holdout", () => {
  assert.equal(
    shouldDecideHoldout({
      targeting: { op: "and", all: [{ op: "page_type", is: "product" }] },
      ctx,
      now: 2000,
      frequency: parseFrequency({}),
      state,
      campaign: {},
    }),
    false,
  );
  assert.equal(
    shouldDecideHoldout({
      targeting: { op: "and", all: [{ op: "page_type", is: "page" }] },
      ctx,
      now: 2000,
      frequency: parseFrequency({}),
      state,
      campaign: {},
    }),
    true,
  );
});

test("frequency cap also blocks holdout after targeting matches", () => {
  assert.equal(
    shouldDecideHoldout({
      targeting: { op: "and", all: [] },
      ctx,
      now: 2000,
      frequency: parseFrequency({}),
      state,
      campaign: { converted: true },
    }),
    false,
  );
});

test("cart.js is only needed when a cart rule exists", () => {
  assert.equal(targetingNeedsCart({ op: "and", all: [{ op: "page_type", is: "product" }] }), false);
  assert.equal(
    targetingNeedsCart({ op: "and", all: [{ op: "cart_total", comparator: "gte", amount: 10 }] }),
    true,
  );
});

test("Liquid page context supplies page type, cart dollars, and logged-in without PII keys", () => {
  const w = {
    __EMAIL_POPUP_CTX__: {
      pageType: "product",
      customerId: 42,
      cartTotal: 1250,
    },
    document: { referrer: "https://google.com/search" },
    location: { pathname: "/products/hat", search: "?utm_source=ig" },
  } as unknown as Window & WindowGlobals;
  const page = readPageContext(w, { pathname: "/products/hat", search: "?utm_source=ig" });
  assert.equal(page.pageType, "product");
  assert.equal(page.loggedIn, true);
  assert.equal(page.cartTotal, 12.5);
  assert.equal(page.referrerDomain, "google.com");
  assert.equal("email" in (w.__EMAIL_POPUP_CTX__ || {}), false);
});
