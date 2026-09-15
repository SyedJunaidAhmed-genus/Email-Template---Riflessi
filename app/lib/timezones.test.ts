/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMON_TIMEZONES, dashboardTimezoneOptions, listIanaTimezones, timezoneOptionLabel } from "./timezones.ts";

test("dashboard timezone options include common zones and the full IANA list", () => {
  const zones = listIanaTimezones();
  assert.ok(zones.includes("UTC"));
  assert.ok(zones.includes("America/New_York"));
  assert.ok(zones.includes("Asia/Karachi"));
  assert.ok(zones.length > 100);
  const options = dashboardTimezoneOptions("Asia/Karachi");
  assert.equal(options[0]?.id, "America/New_York");
  assert.equal(options[0]?.group, "common");
  assert.ok(options.some((item) => item.id === "Asia/Karachi" && item.group === "all"));
  assert.equal(options.filter((item) => item.id === "America/New_York").length, 1);
  assert.match(timezoneOptionLabel("Asia/Karachi"), /Asia\/Karachi \(UTC/);
  assert.ok(COMMON_TIMEZONES.some((item) => item.id === "Asia/Tokyo"));
});
