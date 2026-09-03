export function shopDate(iso: string | Date | null | undefined, timeZone: string): string | null {
  if (!iso) return null;
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export type DatePreset =
  | "today"
  | "yesterday"
  | "last_7"
  | "last_14"
  | "last_30"
  | "this_month"
  | "custom";

export function resolveRange(
  preset: string | null,
  timezone: string,
  customStart?: string | null,
  customEnd?: string | null,
): { start: string; end: string; preset: DatePreset; compareStart: string; compareEnd: string } {
  const today = shopDate(new Date(), timezone) ?? new Date().toISOString().slice(0, 10);
  const safePreset = (preset || "last_30") as DatePreset;

  let start = today;
  let end = today;

  if (safePreset === "custom" && customStart && customEnd) {
    start = customStart;
    end = customEnd;
  } else {
    switch (safePreset) {
      case "today":
        start = today;
        end = today;
        break;
      case "yesterday":
        start = addDays(today, -1);
        end = start;
        break;
      case "last_7":
        start = addDays(today, -6);
        break;
      case "last_14":
        start = addDays(today, -13);
        break;
      case "last_30":
        start = addDays(today, -29);
        break;
      case "this_month":
        start = `${today.slice(0, 7)}-01`;
        break;
      default:
        start = addDays(today, -29);
        end = today;
    }
  }

  const days = Math.max(
    1,
    Math.round(
      (new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) /
        86_400_000,
    ) + 1,
  );
  const compareEnd = addDays(start, -1);
  const compareStart = addDays(compareEnd, -(days - 1));

  return {
    start,
    end,
    preset: safePreset === "custom" ? "custom" : safePreset,
    compareStart,
    compareEnd,
  };
}

export function formatPausedOn(iso: string | null, timeZone: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZone || "UTC",
    day: "numeric",
    month: "short",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZone || "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return `${day} at ${time}`;
}

export const DATE_PRESETS: Array<{ id: DatePreset; label: string }> = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "last_7", label: "Last 7 days" },
  { id: "last_14", label: "Last 14 days" },
  { id: "last_30", label: "Last 30 days" },
  { id: "this_month", label: "This month" },
  { id: "custom", label: "Custom" },
];
