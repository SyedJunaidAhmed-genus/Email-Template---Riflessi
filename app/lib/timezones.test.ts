/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMON_TIMEZONES, dashboardTimezoneOptions, listIanaTimezones, timezoneOffsetMinutes, timezoneOptionLabel } from "./timezones.ts";

test("dashboard timezone options include common zones and the full IANA list", () => {
  const zones = listIanaTimezones();
  assert.ok(zones.includes("UTC"));
  assert.ok(zones.includes("America/New_York"));
  assert.ok(zones.includes("Asia/Karachi"));
  assert.ok(zones.length > 100);
  const at = new Date("2026-01-15T12:00:00Z");
  const options = dashboardTimezoneOptions("Asia/Karachi", at);
  assert.ok(options.some((item) => item.id === "Asia/Karachi"));
  assert.equal(options.filter((item) => item.id === "America/New_York").length, 1);
  assert.match(timezoneOptionLabel("Asia/Karachi", undefined, at), /Asia\/Karachi \(UTC/);
  assert.ok(COMMON_TIMEZONES.some((item) => item.id === "Asia/Tokyo"));
});

test("dashboard timezone options sort from behind UTC to ahead", () => {
  const at = new Date("2026-01-15T12:00:00Z");
  const options = dashboardTimezoneOptions("UTC", at);
  for (let i = 1; i < options.length; i++) {
    const previous = timezoneOffsetMinutes(options[i - 1]!.id, at);
    const next = timezoneOffsetMinutes(options[i]!.id, at);
    assert.ok(
      previous <= next,
      `${options[i - 1]?.id} (${previous}) should not follow ${options[i]?.id} (${next})`,
    );
  }
  const index = (id: string) => options.findIndex((item) => item.id === id);
  assert.ok(index("Pacific/Honolulu") < index("UTC"));
  assert.ok(index("UTC") < index("Asia/Tokyo"));
  assert.ok(timezoneOffsetMinutes(options[0]!.id, at) < 0);
  assert.ok(timezoneOffsetMinutes(options[options.length - 1]!.id, at) > 0);
  assert.match(options[0]!.label, /UTC-/);
  assert.match(options[options.length - 1]!.label, /UTC\+/);
});
