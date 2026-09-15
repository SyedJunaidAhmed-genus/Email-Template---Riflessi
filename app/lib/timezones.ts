export const COMMON_TIMEZONES = [
  { id: "America/New_York", label: "Eastern Time" },
  { id: "America/Chicago", label: "Central Time" },
  { id: "America/Denver", label: "Mountain Time" },
  { id: "America/Los_Angeles", label: "Pacific Time" },
  { id: "Europe/London", label: "GMT" },
  { id: "Europe/Paris", label: "CET" },
  { id: "Australia/Sydney", label: "AET" },
  { id: "Asia/Singapore", label: "SGT" },
  { id: "Asia/Tokyo", label: "JST" },
] as const;

export type TimezoneOption = { id: string; label: string; group: "common" | "all" };

export function timezoneUtcLabel(zone: string, at = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "longOffset",
    }).formatToParts(at);
    const raw = parts.find((part) => part.type === "timeZoneName")?.value || "UTC";
    return raw.replace(/^GMT/, "UTC");
  } catch {
    return "UTC";
  }
}

export function timezoneOptionLabel(zone: string, friendly?: string): string {
  const utc = timezoneUtcLabel(zone);
  return friendly ? `${friendly} (${utc})` : `${zone} (${utc})`;
}

export function listIanaTimezones(): string[] {
  const zones = new Set<string>(["UTC"]);
  try {
    if (typeof Intl.supportedValuesOf === "function") {
      for (const zone of Intl.supportedValuesOf("timeZone")) zones.add(zone);
    }
  } catch {
    for (const item of COMMON_TIMEZONES) zones.add(item.id);
  }
  return [...zones];
}

export function dashboardTimezoneOptions(selected = ""): TimezoneOption[] {
  const zones = listIanaTimezones();
  const commonIds = new Set<string>(COMMON_TIMEZONES.map((item) => item.id));
  const options: TimezoneOption[] = COMMON_TIMEZONES.filter((item) => zones.includes(item.id)).map((item) => ({
    id: item.id,
    label: timezoneOptionLabel(item.id, item.label),
    group: "common",
  }));
  const rest = zones.filter((id) => !commonIds.has(id));
  if (selected && !zones.includes(selected) && parseableZone(selected)) {
    rest.unshift(selected);
  }
  rest.sort((left, right) => left.localeCompare(right));
  for (const id of rest) {
    options.push({ id, label: timezoneOptionLabel(id), group: "all" });
  }
  return options;
}

function parseableZone(zone: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
