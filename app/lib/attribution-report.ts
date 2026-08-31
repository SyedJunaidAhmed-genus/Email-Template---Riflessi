export const REPORT_EXPORT_MAX = 5000;
export const UNKNOWN_CAMPAIGN_ID = "00000000-0000-0000-0000-000000000000";

export type AttributedOrderRow = {
  shopifyOrderId: string;
  orderedAt: string;
  orderTotal: number;
  currencyCode: string;
  subscriberEmail: string;
  campaignId: string;
  campaignName: string;
  variantId: string;
  variantName: string;
  gameId: string;
  codeUsed: string;
  attributionType: "code" | "signup_window";
};

export type LtvFactRow = {
  captureMonth: string;
  campaignId: string;
  campaignName: string;
  gameId: string;
  subscribers: number;
  orders: number;
  revenue: number;
};

export type CodeFactTotals = {
  rewardId: string;
  issued: number;
  redeemed: number;
  revenue: number;
};

export type CodePerformanceRow = {
  rewardId: string;
  rewardName: string;
  issued: number;
  redeemed: number;
  redemptionRate: number;
  revenue: number;
  averageOrderValue: number | null;
  baselineAov: number | null;
};

export function isDrivenOrder(row: AttributedOrderRow): boolean {
  return row.attributionType === "code";
}

export function drivenOrders(rows: AttributedOrderRow[]): AttributedOrderRow[] {
  return rows.filter(isDrivenOrder);
}

export function ltvPerSubscriber(row: Pick<LtvFactRow, "revenue" | "subscribers">): number {
  if (!row.subscribers) return 0;
  return row.revenue / row.subscribers;
}

export function mergeLtvFacts(rows: LtvFactRow[]): LtvFactRow[] {
  const byBucket = new Map<string, LtvFactRow>();
  for (const row of rows) {
    const key = `${row.captureMonth}:${row.campaignId}:${row.gameId}`;
    const current = byBucket.get(key) ?? {
      captureMonth: row.captureMonth,
      campaignId: row.campaignId,
      campaignName: row.campaignName,
      gameId: row.gameId,
      subscribers: 0,
      orders: 0,
      revenue: 0,
    };
    if (!current.campaignName) current.campaignName = row.campaignName;
    current.subscribers += row.subscribers;
    current.orders += row.orders;
    current.revenue += row.revenue;
    byBucket.set(key, current);
  }
  return [...byBucket.values()];
}

export function mergeCodeFacts(rows: CodeFactTotals[]): CodeFactTotals[] {
  const byReward = new Map<string, CodeFactTotals>();
  for (const row of rows) {
    const current = byReward.get(row.rewardId) ?? {
      rewardId: row.rewardId,
      issued: 0,
      redeemed: 0,
      revenue: 0,
    };
    current.issued += row.issued;
    current.redeemed += row.redeemed;
    current.revenue += row.revenue;
    byReward.set(row.rewardId, current);
  }
  return [...byReward.values()];
}

export function toCodePerformance(
  totals: CodeFactTotals[],
  names: Record<string, string>,
  baselineAov: number | null,
): CodePerformanceRow[] {
  return totals.map((row) => ({
    rewardId: row.rewardId,
    rewardName: names[row.rewardId] || row.rewardId,
    issued: row.issued,
    redeemed: row.redeemed,
    redemptionRate: row.issued ? row.redeemed / row.issued : 0,
    revenue: row.revenue,
    averageOrderValue: row.redeemed ? row.revenue / row.redeemed : null,
    baselineAov,
  }));
}

export function baselineAov(orders: number, revenue: number): number | null {
  if (!orders) return null;
  return revenue / orders;
}

export function clipExport<T>(rows: T[]): { rows: T[]; truncated: boolean } {
  if (rows.length <= REPORT_EXPORT_MAX) return { rows, truncated: false };
  return { rows: rows.slice(0, REPORT_EXPORT_MAX), truncated: true };
}

export function attributedOrderCsv(rows: AttributedOrderRow[]): string {
  const lines = ["Order,Date,Subscriber email,Campaign,Variant,Game,Code used,Order total"];
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.shopifyOrderId),
        csvCell(row.orderedAt),
        csvCell(row.subscriberEmail),
        csvCell(row.campaignName),
        csvCell(row.variantName),
        csvCell(row.gameId),
        csvCell(row.codeUsed),
        row.orderTotal,
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export function ltvCsv(rows: Array<LtvFactRow & { ltv: number }>): string {
  const lines = ["Capture month,Campaign,Game,Subscribers,Orders,Revenue,LTV"];
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.captureMonth),
        csvCell(row.campaignName),
        csvCell(row.gameId),
        row.subscribers,
        row.orders,
        row.revenue,
        row.ltv,
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export function codePerformanceCsv(rows: CodePerformanceRow[]): string {
  const lines = ["Reward,Issued,Redeemed,Redemption rate,Revenue,Average order value,Store baseline AOV"];
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.rewardName),
        row.issued,
        row.redeemed,
        row.redemptionRate,
        row.revenue,
        row.averageOrderValue ?? "",
        row.baselineAov ?? "",
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
