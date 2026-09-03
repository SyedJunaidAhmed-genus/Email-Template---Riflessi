export type ShopSliceTotals = {
  impressions: number;
  unique_visitors: number;
  submits: number;
  emails_captured: number;
  sms_captured: number;
  attributed_revenue: number;
};

export type SliceDetailRow = {
  reportDate: string;
  variantId: string;
  campaignId: string;
  impressions: number;
  gameStarts: number;
  gameCompletes: number;
  submits: number;
  emails: number;
  sms: number;
  attributedRevenue: number;
  durationBuckets: number[];
};

const EMPTY_FACTS: ShopSliceTotals = {
  impressions: 0,
  unique_visitors: 0,
  submits: 0,
  emails_captured: 0,
  sms_captured: 0,
  attributed_revenue: 0,
};

export function mergeDurationBuckets(current: number[], incoming: unknown): number[] {
  const buckets = Array.isArray(incoming)
    ? incoming.map((n) => Number(n || 0))
    : Array(16).fill(0);
  const next = current.length >= 16 ? [...current] : [...current, ...Array(16 - current.length).fill(0)];
  return next.map((count, i) => count + (buckets[i] ?? 0));
}

export function sliceRowsToShopFacts(rows: SliceDetailRow[]): {
  current: ShopSliceTotals;
  trend: Array<ShopSliceTotals & { date: string }>;
} {
  const byDate = new Map<string, ShopSliceTotals & { date: string }>();
  const current = { ...EMPTY_FACTS };
  for (const row of rows) {
    current.impressions += row.impressions;
    current.submits += row.submits;
    current.emails_captured += row.emails;
    current.sms_captured += row.sms;
    current.attributed_revenue += row.attributedRevenue;
    const day = byDate.get(row.reportDate) ?? { date: row.reportDate, ...EMPTY_FACTS };
    day.impressions += row.impressions;
    day.submits += row.submits;
    day.emails_captured += row.emails;
    day.sms_captured += row.sms;
    day.attributed_revenue += row.attributedRevenue;
    byDate.set(row.reportDate, day);
  }
  return { current, trend: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)) };
}

export function sumCodesIssued(
  rows: Array<{ campaignId: string; variantId: string; issued: number }>,
  gameByVariant?: Map<string, string | null>,
  gameId?: string,
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of rows) {
    if (gameId && gameByVariant?.get(row.variantId) !== gameId) continue;
    totals[row.campaignId] = (totals[row.campaignId] ?? 0) + row.issued;
  }
  return totals;
}

export function sliceRowsToCampaignFacts(
  rows: SliceDetailRow[],
): Record<
  string,
  { impressions: number; submits: number; emails_captured: number; sms_captured: number; attributed_revenue: number }
> {
  const totals: Record<
    string,
    { impressions: number; submits: number; emails_captured: number; sms_captured: number; attributed_revenue: number }
  > = {};
  for (const row of rows) {
    const current = totals[row.campaignId] ?? {
      impressions: 0,
      submits: 0,
      emails_captured: 0,
      sms_captured: 0,
      attributed_revenue: 0,
    };
    current.impressions += row.impressions;
    current.submits += row.submits;
    current.emails_captured += row.emails;
    current.sms_captured += row.sms;
    current.attributed_revenue += row.attributedRevenue;
    totals[row.campaignId] = current;
  }
  return totals;
}
