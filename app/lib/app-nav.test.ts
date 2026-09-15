/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appPageHeading,
  appPathname,
  appPendingKind,
  isAppPageSwitch,
  pathFromHref,
  shouldRevalidateAppLayout,
} from "./app-nav.ts";

test("sidebar path changes are page switches even when App Bridge updates the URL first", () => {
  assert.equal(appPathname("/app/subscribers/"), "/app/subscribers");
  assert.equal(isAppPageSwitch("/app/campaigns", "/app/subscribers"), true);
  assert.equal(isAppPageSwitch("/app/subscribers", "/app/subscribers?q=a"), false);
  assert.equal(appPendingKind("/app/subscribers"), "subscribers");
  assert.equal(appPageHeading("/app/subscribers"), "Subscribers");
  assert.equal(appPageHeading("/app/campaigns"), "Campaigns");
  assert.deepEqual(pathFromHref("/app/subscribers"), { pathname: "/app/subscribers", search: "" });
});

test("app layout skips shop revalidation on in-app GET navigation", () => {
  assert.equal(
    shouldRevalidateAppLayout({
      formMethod: "GET",
      currentPathname: "/app/campaigns",
      nextPathname: "/app/subscribers",
    }),
    false,
  );
  assert.equal(
    shouldRevalidateAppLayout({
      formMethod: "POST",
      currentPathname: "/app/settings",
      nextPathname: "/app/settings",
    }),
    true,
  );
  assert.equal(
    shouldRevalidateAppLayout({
      formMethod: "GET",
      currentPathname: "/app/billing",
      nextPathname: "/app",
    }),
    true,
  );
});
