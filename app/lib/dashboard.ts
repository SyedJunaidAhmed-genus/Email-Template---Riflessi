import { addDays } from "./dates.ts";
import { conversionRate } from "./format.ts";

export const HOLDOUT_MIN_SESSIONS = 1000;

export type ShopFactDay = {
  date: string;
  impressions: number;
  unique_visitors: number;
  submits: number;
  emails_captured: number;
  sms_captured: number;
  attributed_revenue: number;
};

export type HoldoutDay = {
  date: string;
  holdoutSessions: number;
  exposedSessions: number;
  holdoutOrders: number;
  exposedOrders: number;
  holdoutRevenue: number;
  exposedRevenue: number;
};

export type HoldoutTotals = Omit<HoldoutDay, "date">;

export type CampaignFacts = {
  impressions: number;
  submits: number;
  emails_captured: number;
  sms_captured: number;
  attributed_revenue: number;
};

export type CampaignTableInput = {
  id: string;
  name: string;
  status: string;
  current: CampaignFacts;
  previous: CampaignFacts;
  codesIssued: number;
  attributedRevenue: number;
};

export type CampaignSortKey =
  | "name"
  | "status"
  | "impressions"
  | "submits"
  | "submitRate"
  | "emails"
  | "sms"
  | "codes"
  | "revenue"
  | "trend";

export type CampaignTableRow = {
  id: string;
  name: string;
  status: string;
  impressions: number;
  submits: number;
  submitRate: number;
  emails: number;
  sms: number;
  codesIssued: number;
  attributedRevenue: number;
  previousEmails: number;
  trend: "up" | "down" | "flat";
};

export type IncrementalResult = {
  incrementalRevenue: number;
  lift: number | null;
  ciLow: number;
  ciHigh: number;
  exposedSessions: number;
  holdoutSessions: number;
  exposedRevenue: number;
  holdoutRevenue: number;
  ready: boolean;
  sessionsNeeded: number;
};

export function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export function fillShopTrend(
  trend: ShopFactDay[],
  start: string,
  end: string,
): ShopFactDay[] {
  const byDate = new Map(trend.map((row) => [row.date, row]));
  return eachDate(start, end).map((date) => {
    const row = byDate.get(date);
    return (
      row ?? {
        date,
        impressions: 0,
        unique_visitors: 0,
        submits: 0,
        emails_captured: 0,
        sms_captured: 0,
        attributed_revenue: 0,
      }
    );
  });
}

export function fillHoldoutTrend(
  trend: HoldoutDay[],
  start: string,
  end: string,
): HoldoutDay[] {
  const byDate = new Map(trend.map((row) => [row.date, row]));
  return eachDate(start, end).map((date) => {
    const row = byDate.get(date);
    return (
      row ?? {
        date,
        holdoutSessions: 0,
        exposedSessions: 0,
        holdoutOrders: 0,
        exposedOrders: 0,
        holdoutRevenue: 0,
        exposedRevenue: 0,
      }
    );
  });
}

export function fillAmountTrend(
  trend: Array<{ date: string; amount: number }>,
  start: string,
  end: string,
): number[] {
  const byDate = new Map(trend.map((row) => [row.date, row.amount]));
  return eachDate(start, end).map((date) => byDate.get(date) ?? 0);
}

export function periodDelta(current: number, previous: number): number | null {
  if (!previous) return null;
  return (current - previous) / previous;
}

export function sparklineRates(days: ShopFactDay[]): number[] {
  return days.map((day) => conversionRate(day.submits, day.impressions));
}

function sessionRevenueVariance(revenue: number, orders: number, sessions: number): number {
  if (sessions <= 0) return 0;
  const p = Math.min(1, Math.max(0, orders / sessions));
  const aov = orders > 0 ? revenue / orders : 0;
  return p * (1 - p) * aov * aov;
}

export function incrementalFromHoldout(totals: HoldoutTotals): IncrementalResult {
  const exposedSessions = totals.exposedSessions;
  const holdoutSessions = totals.holdoutSessions;
  const exposedRevenue = totals.exposedRevenue;
  const holdoutRevenue = totals.holdoutRevenue;
  const exposedRps = exposedSessions ? exposedRevenue / exposedSessions : 0;
  const holdoutRps = holdoutSessions ? holdoutRevenue / holdoutSessions : 0;
  const incrementalRevenue = (exposedRps - holdoutRps) * exposedSessions;
  const lift = holdoutRps === 0 ? null : (exposedRps - holdoutRps) / holdoutRps;

  const seExposed = Math.sqrt(sessionRevenueVariance(exposedRevenue, totals.exposedOrders, exposedSessions) / Math.max(exposedSessions, 1));
  const seHoldout = Math.sqrt(sessionRevenueVariance(holdoutRevenue, totals.holdoutOrders, holdoutSessions) / Math.max(holdoutSessions, 1));
  const seInc = Math.sqrt(seExposed * seExposed + seHoldout * seHoldout) * exposedSessions;
  const z = 1.96;

  const minArm = Math.min(exposedSessions, holdoutSessions);
  const sessionsNeeded = Math.max(0, HOLDOUT_MIN_SESSIONS - minArm);

  return {
    incrementalRevenue,
    lift,
    ciLow: incrementalRevenue - z * seInc,
    ciHigh: incrementalRevenue + z * seInc,
    exposedSessions,
    holdoutSessions,
    exposedRevenue,
    holdoutRevenue,
    ready: minArm >= HOLDOUT_MIN_SESSIONS,
    sessionsNeeded,
  };
}

export function dailyIncrementalSeries(days: HoldoutDay[]): number[] {
  return days.map((day) => incrementalFromHoldout(day).incrementalRevenue);
}

/** Submit rate vs the compare period — the conversion column already on this table. */
export function campaignTrend(currentRate: number, previousRate: number): "up" | "down" | "flat" {
  if (currentRate > previousRate) return "up";
  if (currentRate < previousRate) return "down";
  return "flat";
}

export function buildCampaignRows(
  input: CampaignTableInput[],
  options?: { compare?: boolean },
): CampaignTableRow[] {
  const compare = options?.compare !== false;
  return input.map((row) => {
    const submitRate = conversionRate(row.current.submits, row.current.impressions);
    const previousRate = conversionRate(row.previous.submits, row.previous.impressions);
    const emails = row.current.emails_captured;
    return {
      id: row.id,
      name: row.name,
      status: row.status,
      impressions: row.current.impressions,
      submits: row.current.submits,
      submitRate,
      emails,
      sms: row.current.sms_captured,
      codesIssued: row.codesIssued,
      attributedRevenue: row.attributedRevenue,
      previousEmails: row.previous.emails_captured,
      trend: compare ? campaignTrend(submitRate, previousRate) : "flat",
    };
  });
}

function sortValue(row: CampaignTableRow, key: CampaignSortKey): string | number {
  switch (key) {
    case "name":
      return row.name.toLowerCase();
    case "status":
      return row.status;
    case "impressions":
      return row.impressions;
    case "submits":
      return row.submits;
    case "submitRate":
      return row.submitRate;
    case "emails":
      return row.emails;
    case "sms":
      return row.sms;
    case "codes":
      return row.codesIssued;
    case "revenue":
      return row.attributedRevenue;
    case "trend":
      return row.trend === "up" ? 1 : row.trend === "down" ? -1 : 0;
    default:
      return row.name.toLowerCase();
  }
}

export function parseCampaignSort(
  sort: string | null,
  dir: string | null,
): { key: CampaignSortKey; dir: "asc" | "desc" } {
  const keys: CampaignSortKey[] = [
    "name",
    "status",
    "impressions",
    "submits",
    "submitRate",
    "emails",
    "sms",
    "codes",
    "revenue",
    "trend",
  ];
  const key = keys.includes(sort as CampaignSortKey) ? (sort as CampaignSortKey) : "impressions";
  return { key, dir: dir === "asc" ? "asc" : "desc" };
}

export function sortCampaignRows(
  rows: CampaignTableRow[],
  key: CampaignSortKey,
  dir: "asc" | "desc",
): CampaignTableRow[] {
  const copy = [...rows];
  copy.sort((a, b) => {
    const av = sortValue(a, key);
    const bv = sortValue(b, key);
    let cmp = 0;
    if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
    else cmp = String(av).localeCompare(String(bv));
    return dir === "asc" ? cmp : -cmp;
  });
  return copy;
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function campaignRowsToCsv(rows: CampaignTableRow[], currency: string): string {
  const header = [
    "Name",
    "Status",
    "Impressions",
    "Submits",
    "Submit rate",
    "Emails",
    "SMS",
    "Codes issued",
    `Attributed revenue (${currency})`,
    "Trend",
  ];
  const lines = [header.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.name,
        row.status,
        row.impressions,
        row.submits,
        row.submitRate,
        row.emails,
        row.sms,
        row.codesIssued,
        row.attributedRevenue,
        row.trend,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}
