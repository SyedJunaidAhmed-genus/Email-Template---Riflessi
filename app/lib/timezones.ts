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
    return raw.replace(/^GMT/, "UTC").replace("\u2212", "-");
  } catch {
    return "UTC";
  }
}

export function timezoneOffsetMinutes(zone: string, at = new Date()): number {
  const label = timezoneUtcLabel(zone, at);
  const match = label.match(/UTC([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] || 0));
}

export function timezoneOptionLabel(zone: string, friendly?: string, at = new Date()): string {
  const utc = timezoneUtcLabel(zone, at);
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

export function dashboardTimezoneOptions(selected = "", at = new Date()): TimezoneOption[] {
  const zones = new Set(listIanaTimezones());
  if (selected && parseableZone(selected)) zones.add(selected);
  const commonIds = new Set<string>(COMMON_TIMEZONES.map((item) => item.id));
  const friendly = new Map<string, string>(COMMON_TIMEZONES.map((item) => [item.id, item.label]));
  return [...zones]
    .sort((left, right) => {
      const diff = timezoneOffsetMinutes(left, at) - timezoneOffsetMinutes(right, at);
      return diff !== 0 ? diff : left.localeCompare(right);
    })
    .map((id) => ({
      id,
      label: timezoneOptionLabel(id, friendly.get(id), at),
      group: commonIds.has(id) ? "common" : "all",
    }));
}

function parseableZone(zone: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
