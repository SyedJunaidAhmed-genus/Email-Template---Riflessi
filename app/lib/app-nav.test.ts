/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  appPageHeading,
  appPathname,
  appPendingKind,
  inAppDestination,
  isAppPageSwitch,
  pathFromHref,
  rememberInAppClick,
  resolvePendingShell,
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

test("in-app link clicks keep query-only hrefs on the current page", () => {
  assert.deepEqual(inAppDestination("/app/subscribers", "/app/campaigns"), {
    pathname: "/app/subscribers",
    search: "",
  });
  assert.deepEqual(inAppDestination("?page=2", "/app/campaigns"), {
    pathname: "/app/campaigns",
    search: "?page=2",
  });
  assert.equal(inAppDestination("/editor/variant", "/app"), null);
  assert.equal(inAppDestination("#filters", "/app/reports"), null);
  assert.equal(isAppPageSwitch("/app/campaigns", inAppDestination("?page=2", "/app/campaigns")?.pathname || ""), false);
});

test("link targets that must not open the pending shell are ignored", () => {
  assert.equal(inAppDestination("", "/app"), null);
  assert.equal(inAppDestination("mailto:support@genus.community", "/app"), null);
  assert.equal(inAppDestination("javascript:void(0)", "/app"), null);
  assert.equal(inAppDestination("https://admin.shopify.com/store/x", "/app"), null);
  assert.deepEqual(inAppDestination("https://app.example/app/campaigns?page=2", "/app"), {
    pathname: "/app/campaigns",
    search: "?page=2",
  });
  assert.deepEqual(inAppDestination("/app/reports?type=funnel", "/app"), {
    pathname: "/app/reports",
    search: "?type=funnel",
  });
  assert.equal(rememberInAppClick(null, "?export=csv", "/app/subscribers"), null);
  assert.equal(rememberInAppClick(null, "/editor/abc", "/app/campaigns"), null);
});

test("a sidebar or breadcrumb click shows the destination shell before the loader starts", () => {
  const clicked = rememberInAppClick(null, "/app/campaigns", "/app/campaigns/cmp_1");
  assert.deepEqual(clicked, {
    pathname: "/app/campaigns",
    search: "",
    origin: "/app/campaigns/cmp_1",
  });
  assert.deepEqual(
    resolvePendingShell({
      locationPathname: "/app/campaigns/cmp_1",
      navigationState: "idle",
      clicked,
    }),
    { pathname: "/app/campaigns", search: "" },
  );
});

test("the shell stays up when the URL jumps to the destination before data arrives", () => {
  const clicked = rememberInAppClick(null, "/app/subscribers", "/app/settings");
  const shell = resolvePendingShell({
    locationPathname: "/app/subscribers",
    navigationState: "loading",
    navigationPathname: "/app/subscribers",
    navigationSearch: "",
    clicked,
  });
  assert.deepEqual(shell, { pathname: "/app/subscribers", search: "" });
});

test("a loader redirect clears the shell instead of keeping the clicked page", () => {
  const clicked = rememberInAppClick(null, "/app", "/app/campaigns");
  assert.deepEqual(
    resolvePendingShell({
      locationPathname: "/app/campaigns",
      navigationState: "loading",
      navigationPathname: "/app/setup",
      navigationSearch: "",
      clicked,
    }),
    { pathname: "/app/setup", search: "" },
  );
  assert.equal(
    resolvePendingShell({
      locationPathname: "/app/setup",
      navigationState: "idle",
      clicked,
    }),
    null,
  );
});

test("a menu click during a same-page load still shows the new page", () => {
  const clicked = rememberInAppClick(null, "/app/settings", "/app/subscribers");
  assert.deepEqual(
    resolvePendingShell({
      locationPathname: "/app/subscribers",
      navigationState: "loading",
      navigationPathname: "/app/subscribers",
      navigationSearch: "?q=ada",
      clicked,
    }),
    { pathname: "/app/settings", search: "" },
  );
});

test("hash links stay on the current page", () => {
  assert.equal(appPathname("/app/settings#developer"), "/app/settings");
  assert.equal(rememberInAppClick(null, "/app/settings#developer", "/app/settings"), null);
  assert.equal(isAppPageSwitch("/app/settings", "/app/settings#developer"), false);
});

test("the shell hides once the destination page has loaded", () => {
  const clicked = rememberInAppClick(null, "/app", "/app/billing");
  assert.equal(
    resolvePendingShell({
      locationPathname: "/app",
      navigationState: "idle",
      clicked,
    }),
    null,
  );
});

test("same-page filter and pagination changes do not replace the page with a shell", () => {
  assert.equal(
    resolvePendingShell({
      locationPathname: "/app/subscribers",
      navigationState: "loading",
      navigationPathname: "/app/subscribers",
      navigationSearch: "?q=a",
      clicked: null,
    }),
    null,
  );
  assert.equal(isAppPageSwitch("/app/reports", "/app/reports"), false);
  assert.equal(isAppPageSwitch("/app/campaigns/", "/app/campaigns"), false);
});

test("a second click keeps the original page as the shell origin", () => {
  const first = rememberInAppClick(null, "/app/reports", "/app");
  const second = rememberInAppClick(first, "/app/settings", "/app/reports");
  assert.equal(second?.origin, "/app");
  assert.equal(second?.pathname, "/app/settings");
  assert.deepEqual(
    resolvePendingShell({
      locationPathname: "/app/reports",
      navigationState: "loading",
      navigationPathname: "/app/settings",
      navigationSearch: "",
      clicked: second,
    }),
    { pathname: "/app/settings", search: "" },
  );
});

test("saving a form on the same page does not show the route shell", () => {
  assert.equal(
    resolvePendingShell({
      locationPathname: "/app/settings",
      navigationState: "submitting",
      navigationPathname: "/app/settings",
      navigationSearch: "",
      clicked: null,
    }),
    null,
  );
});

test("every side-menu route has a pending heading", () => {
  const cases: Array<[string, string]> = [
    ["/app", "Email Popup"],
    ["/app/campaigns", "Campaigns"],
    ["/app/campaigns/cmp_1", "Campaign"],
    ["/app/reports?type=funnel", "Reports"],
    ["/app/ab-tests", "Tests"],
    ["/app/subscribers/", "Subscribers"],
    ["/app/integrations", "Integrations"],
    ["/app/settings", "Settings"],
    ["/app/billing", "Usage billing"],
    ["/app/setup", "Set up your first popup"],
  ];
  for (const [path, heading] of cases) {
    assert.equal(appPageHeading(path), heading, path);
    assert.notEqual(appPendingKind(path), "other", path);
  }
});

test("pending pages show hardcoded copy and skeletons instead of a spinner", () => {
  const pending = readFileSync(new URL("../components/app-page-pending.tsx", import.meta.url), "utf8");
  const skeleton = readFileSync(new URL("../components/skeleton.tsx", import.meta.url), "utf8");
  const dataLoading = readFileSync(new URL("../components/data-loading.tsx", import.meta.url), "utf8");
  const requiredCopy = [
    "Open a row’s consent snapshot when a complaint arrives.",
    "Show templates on your storefront, collect emails and SMS, and send every",
    "Your campaigns",
    "Create campaign",
    "A/B test",
    "A permanent log of every test",
    "TAG_CUSTOMERS_LABEL",
    "Pausing stops all popups on your storefront immediately.",
    "Thirty templates: six flows and five looks. Phone always comes after email.",
    "needs one usage approval",
    "Emails captured",
    "Name",
    "Status",
    "Views",
  ];
  for (const copy of requiredCopy) {
    assert.equal(pending.includes(copy) || skeleton.includes(copy), true, copy);
  }
  assert.match(pending, /SkeletonTable|SkeletonLines|DashboardSkeleton|FieldSkeleton/);
  assert.doesNotMatch(pending, /s-spinner/);
  assert.doesNotMatch(dataLoading, /s-spinner/);
  assert.match(skeleton, /aria-busy="true"/);
  assert.match(skeleton, /ep-skel-bar/);
});

describe("production route shell", () => {
  test("a redirect back to the page the merchant started on does not cover it", () => {
    const clicked = rememberInAppClick(null, "/app", "/app/setup");
    assert.ok(clicked);
    assert.equal(
      resolvePendingShell({
        locationPathname: "/app/setup",
        navigationState: "idle",
        sawLoading: true,
        clicked,
      }),
      null,
    );
  });

  test("clicking back to the page you left cancels the in-flight shell", () => {
    const reports = rememberInAppClick(null, "/app/reports", "/app/campaigns");
    assert.equal(rememberInAppClick(reports, "/app/campaigns", "/app/campaigns"), null);
    assert.equal(
      resolvePendingShell({
        locationPathname: "/app/campaigns",
        navigationState: "idle",
        sawLoading: true,
        clicked: reports,
      }),
      null,
    );
  });

  test("the shell shown before the loader starts is unchanged when loading has not begun", () => {
    const clicked = rememberInAppClick(null, "/app/campaigns", "/app/campaigns/cmp_1");
    assert.deepEqual(
      resolvePendingShell({
        locationPathname: "/app/campaigns/cmp_1",
        navigationState: "idle",
        sawLoading: false,
        clicked,
      }),
      { pathname: "/app/campaigns", search: "" },
    );
  });

  test("skeleton filter bars cannot submit and send the merchant to another page", () => {
    const pending = readFileSync(new URL("../components/app-page-pending.tsx", import.meta.url), "utf8");
    const bars = pending.split("<ReportFilterBar").length - 1;
    assert.equal(bars, 2);
    assert.equal(pending.split("onSubmitCapture").length - 1, 2);
  });

  test("billing shell uses the live plan heading", () => {
    const pending = readFileSync(new URL("../components/app-page-pending.tsx", import.meta.url), "utf8");
    assert.match(pending, /Usage billing is active/);
    assert.match(pending, /Approve usage billing/);
  });

  test("shop writers that can change a cached row clear that cache", () => {
    const files = [
      "../lib/shop.server.ts",
      "../lib/auto-delay.server.ts",
      "../lib/billing-usage.server.ts",
      "../lib/jobs.server.ts",
      "../lib/delivery.server.ts",
      "../lib/ops.server.ts",
    ];
    for (const file of files) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      assert.match(source, /clearShopCache\(/, file);
    }
    const sessions = readFileSync(new URL("../lib/session-storage.server.ts", import.meta.url), "utf8");
    const shop = readFileSync(new URL("../lib/shop.server.ts", import.meta.url), "utf8");
    assert.match(sessions, /export function clearSessionCache/);
    assert.match(shop, /clearSessionCache\(\)/);
  });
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
