import supabase from "../db.server";
import { addDays, shopDate } from "./dates";
import type { HoldoutDay, HoldoutTotals } from "./dashboard";

export async function bumpFacts(input: {
  shopId: string;
  campaignId: string;
  reportDate: string;
  impressions?: number;
  uniqueVisitors?: number;
  formOpens?: number;
  submits?: number;
  emails?: number;
  sms?: number;
  closes?: number;
}) {
  const { error } = await supabase.rpc("bump_campaign_facts", {
    p_shop_id: input.shopId,
    p_campaign_id: input.campaignId,
    p_date: input.reportDate,
    p_impressions: input.impressions ?? 0,
    p_unique_visitors: input.uniqueVisitors ?? 0,
    p_form_opens: input.formOpens ?? 0,
    p_submits: input.submits ?? 0,
    p_emails: input.emails ?? 0,
    p_sms: input.sms ?? 0,
    p_closes: input.closes ?? 0,
  });
  if (error) console.error("bump_campaign_facts", error);
}

export async function bumpVariantFacts(input: {
  shopId: string;
  campaignId: string;
  variantId: string;
  reportDate: string;
  device?: string;
  impressions?: number;
  opens?: number;
  closes?: number;
  gameStarts?: number;
  gameCompletes?: number;
  stepAdvances?: number;
  submits?: number;
  emails?: number;
  sms?: number;
  codes?: number;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_variant_facts", {
    p_shop_id: input.shopId,
    p_campaign_id: input.campaignId,
    p_variant_id: input.variantId,
    p_date: input.reportDate,
    p_device: input.device ?? "all",
    p_impressions: input.impressions ?? 0,
    p_opens: input.opens ?? 0,
    p_closes: input.closes ?? 0,
    p_game_starts: input.gameStarts ?? 0,
    p_game_completes: input.gameCompletes ?? 0,
    p_step_advances: input.stepAdvances ?? 0,
    p_submits: input.submits ?? 0,
    p_emails: input.emails ?? 0,
    p_sms: input.sms ?? 0,
    p_codes: input.codes ?? 0,
  });
  if (error) console.error("bump_variant_facts", error);
}

export async function bumpHoldoutFacts(input: {
  shopId: string;
  campaignId: string;
  reportDate: string;
  holdoutSessions?: number;
  exposedSessions?: number;
  holdoutOrders?: number;
  exposedOrders?: number;
  holdoutRevenue?: number;
  exposedRevenue?: number;
}) {
  const { error } = await supabase.rpc("bump_holdout_facts", {
    p_shop_id: input.shopId,
    p_campaign_id: input.campaignId,
    p_date: input.reportDate,
    p_holdout_sessions: input.holdoutSessions ?? 0,
    p_exposed_sessions: input.exposedSessions ?? 0,
    p_holdout_orders: input.holdoutOrders ?? 0,
    p_exposed_orders: input.exposedOrders ?? 0,
    p_holdout_revenue: input.holdoutRevenue ?? 0,
    p_exposed_revenue: input.exposedRevenue ?? 0,
  });
  if (error) console.error("bump_holdout_facts", error);
}

export type ShopFacts = {
  impressions: number;
  unique_visitors: number;
  submits: number;
  emails_captured: number;
  sms_captured: number;
};

const EMPTY_FACTS: ShopFacts = {
  impressions: 0,
  unique_visitors: 0,
  submits: 0,
  emails_captured: 0,
  sms_captured: 0,
};

export async function loadShopFacts(
  shopId: string,
  start: string,
  end: string,
): Promise<{ current: ShopFacts; trend: Array<ShopFacts & { date: string }> }> {
  const { data, error } = await supabase
    .from("daily_shop_facts")
    .select("report_date, impressions, unique_visitors, submits, emails_captured, sms_captured")
    .eq("shop_id", shopId)
    .gte("report_date", start)
    .lte("report_date", end)
    .order("report_date", { ascending: true });
  if (error) throw new Error(error.message);

  const trend = (data ?? []).map((row) => ({
    date: String(row.report_date),
    impressions: Number(row.impressions || 0),
    unique_visitors: Number(row.unique_visitors || 0),
    submits: Number(row.submits || 0),
    emails_captured: Number(row.emails_captured || 0),
    sms_captured: Number(row.sms_captured || 0),
  }));

  const current = trend.reduce<ShopFacts>(
    (acc, day) => ({
      impressions: acc.impressions + day.impressions,
      unique_visitors: acc.unique_visitors + day.unique_visitors,
      submits: acc.submits + day.submits,
      emails_captured: acc.emails_captured + day.emails_captured,
      sms_captured: acc.sms_captured + day.sms_captured,
    }),
    { ...EMPTY_FACTS },
  );

  return { current, trend };
}

export async function loadCampaignFacts(
  shopId: string,
  start: string,
  end: string,
): Promise<
  Record<
    string,
    {
      impressions: number;
      submits: number;
      emails_captured: number;
      sms_captured: number;
    }
  >
> {
  const { data, error } = await supabase
    .from("daily_campaign_facts")
    .select("campaign_id, impressions, submits, emails_captured, sms_captured")
    .eq("shop_id", shopId)
    .gte("report_date", start)
    .lte("report_date", end);
  if (error) throw new Error(error.message);

  const totals: Record<
    string,
    { impressions: number; submits: number; emails_captured: number; sms_captured: number }
  > = {};
  for (const row of data ?? []) {
    const id = String(row.campaign_id);
    const current = totals[id] ?? {
      impressions: 0,
      submits: 0,
      emails_captured: 0,
      sms_captured: 0,
    };
    current.impressions += Number(row.impressions || 0);
    current.submits += Number(row.submits || 0);
    current.emails_captured += Number(row.emails_captured || 0);
    current.sms_captured += Number(row.sms_captured || 0);
    totals[id] = current;
  }
  return totals;
}

const EMPTY_HOLDOUT: HoldoutTotals = {
  holdoutSessions: 0,
  exposedSessions: 0,
  holdoutOrders: 0,
  exposedOrders: 0,
  holdoutRevenue: 0,
  exposedRevenue: 0,
};

export async function loadHoldoutFacts(
  shopId: string,
  start: string,
  end: string,
): Promise<{ totals: HoldoutTotals; trend: HoldoutDay[] }> {
  const { data, error } = await supabase
    .from("daily_holdout_facts")
    .select(
      "report_date, holdout_sessions, exposed_sessions, holdout_orders, exposed_orders, holdout_revenue, exposed_revenue",
    )
    .eq("shop_id", shopId)
    .gte("report_date", start)
    .lte("report_date", end)
    .order("report_date", { ascending: true });
  if (error) throw new Error(error.message);

  const byDate = new Map<string, HoldoutDay>();
  for (const row of data ?? []) {
    const date = String(row.report_date);
    const current = byDate.get(date) ?? {
      date,
      holdoutSessions: 0,
      exposedSessions: 0,
      holdoutOrders: 0,
      exposedOrders: 0,
      holdoutRevenue: 0,
      exposedRevenue: 0,
    };
    current.holdoutSessions += Number(row.holdout_sessions || 0);
    current.exposedSessions += Number(row.exposed_sessions || 0);
    current.holdoutOrders += Number(row.holdout_orders || 0);
    current.exposedOrders += Number(row.exposed_orders || 0);
    current.holdoutRevenue += Number(row.holdout_revenue || 0);
    current.exposedRevenue += Number(row.exposed_revenue || 0);
    byDate.set(date, current);
  }

  const trend = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const totals = trend.reduce<HoldoutTotals>(
    (acc, day) => ({
      holdoutSessions: acc.holdoutSessions + day.holdoutSessions,
      exposedSessions: acc.exposedSessions + day.exposedSessions,
      holdoutOrders: acc.holdoutOrders + day.holdoutOrders,
      exposedOrders: acc.exposedOrders + day.exposedOrders,
      holdoutRevenue: acc.holdoutRevenue + day.holdoutRevenue,
      exposedRevenue: acc.exposedRevenue + day.exposedRevenue,
    }),
    { ...EMPTY_HOLDOUT },
  );
  return { totals, trend };
}

export async function loadCampaignCodesIssued(
  shopId: string,
  start: string,
  end: string,
): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("daily_variant_facts")
    .select("campaign_id, codes_issued")
    .eq("shop_id", shopId)
    .eq("device", "all")
    .gte("report_date", start)
    .lte("report_date", end);
  if (error) throw new Error(error.message);

  const totals: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = String(row.campaign_id);
    totals[id] = (totals[id] ?? 0) + Number(row.codes_issued || 0);
  }
  return totals;
}

export async function loadAttributedRevenue(
  shopId: string,
  start: string,
  end: string,
  timeZone: string,
): Promise<{ total: number; byCampaign: Record<string, number>; trend: Array<{ date: string; amount: number }> }> {
  const { data, error } = await supabase
    .from("attributed_orders")
    .select("campaign_id, order_total, ordered_at, attribution_type")
    .eq("shop_id", shopId)
    .in("attribution_type", ["code", "signup_window"])
    .gte("ordered_at", `${addDays(start, -1)}T00:00:00Z`)
    .lt("ordered_at", `${addDays(end, 2)}T00:00:00Z`);
  if (error) throw new Error(error.message);

  let total = 0;
  const byCampaign: Record<string, number> = {};
  const byDate = new Map<string, number>();
  for (const row of data ?? []) {
    const date = shopDate(row.ordered_at as string, timeZone);
    if (!date || date < start || date > end) continue;
    const amount = Number(row.order_total || 0);
    total += amount;
    const campaignId = row.campaign_id ? String(row.campaign_id) : "";
    if (campaignId) byCampaign[campaignId] = (byCampaign[campaignId] ?? 0) + amount;
    byDate.set(date, (byDate.get(date) ?? 0) + amount);
  }
  const trend = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amount]) => ({ date, amount }));
  return { total, byCampaign, trend };
}

