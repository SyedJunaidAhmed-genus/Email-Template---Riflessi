import supabase from "../db.server";
import type { HoldoutDay, HoldoutTotals } from "./dashboard";
import { mergeDurationBuckets, sliceRowsToCampaignFacts, sliceRowsToShopFacts, sumCodesIssued, type SliceDetailRow } from "./slice-facts";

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

export async function bumpDelayFacts(input: {
  shopId: string;
  delaySeconds: number;
  reportDate: string;
  impressions?: number;
  submits?: number;
}) {
  const { error } = await supabase.rpc("bump_delay_facts", {
    p_shop_id: input.shopId,
    p_delay_seconds: input.delaySeconds,
    p_date: input.reportDate,
    p_impressions: input.impressions ?? 0,
    p_submits: input.submits ?? 0,
  });
  if (error) console.error("bump_delay_facts", error);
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

export async function bumpAttributedFacts(input: {
  shopId: string;
  campaignId: string;
  reportDate: string;
  revenue: number;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_attributed_facts", {
    p_shop_id: input.shopId,
    p_campaign_id: input.campaignId,
    p_date: input.reportDate,
    p_revenue: input.revenue,
  });
  if (error) console.error("bump_attributed_facts", error);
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

export async function bumpGameFacts(input: {
  shopId: string;
  campaignId: string;
  variantId: string;
  reportDate: string;
  device?: string;
  visitorType?: string;
  impressions?: number;
  gameStarts?: number;
  gameCompletes?: number;
  submits?: number;
  emails?: number;
  revenue?: number;
  durationBucket?: number | null;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_game_facts", {
    p_shop_id: input.shopId,
    p_campaign_id: input.campaignId,
    p_variant_id: input.variantId,
    p_date: input.reportDate,
    p_device: input.device ?? "all",
    p_visitor_type: input.visitorType ?? "all",
    p_impressions: input.impressions ?? 0,
    p_game_starts: input.gameStarts ?? 0,
    p_game_completes: input.gameCompletes ?? 0,
    p_submits: input.submits ?? 0,
    p_emails: input.emails ?? 0,
    p_revenue: input.revenue ?? 0,
    p_duration_bucket: input.durationBucket ?? -1,
  });
  if (error) console.error("bump_game_facts", error);
}

export async function bumpSliceFacts(input: {
  shopId: string;
  campaignId: string;
  variantId: string;
  reportDate: string;
  device?: string;
  visitorType?: string;
  country?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  pageType?: string;
  impressions?: number;
  gameStarts?: number;
  gameCompletes?: number;
  submits?: number;
  emails?: number;
  sms?: number;
  revenue?: number;
  durationBucket?: number | null;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_slice_facts", {
    p_shop_id: input.shopId,
    p_campaign_id: input.campaignId,
    p_variant_id: input.variantId,
    p_date: input.reportDate,
    p_device: input.device ?? "all",
    p_visitor_type: input.visitorType ?? "all",
    p_country: input.country ?? "",
    p_utm_source: input.utmSource ?? "",
    p_utm_medium: input.utmMedium ?? "",
    p_utm_campaign: input.utmCampaign ?? "",
    p_page_type: input.pageType ?? "",
    p_impressions: input.impressions ?? 0,
    p_game_starts: input.gameStarts ?? 0,
    p_game_completes: input.gameCompletes ?? 0,
    p_submits: input.submits ?? 0,
    p_emails: input.emails ?? 0,
    p_sms: input.sms ?? 0,
    p_revenue: input.revenue ?? 0,
    p_duration_bucket: input.durationBucket ?? -1,
  });
  if (error) console.error("bump_slice_facts", error);
}

export async function bumpStepFacts(input: {
  shopId: string;
  variantId: string;
  stepId: string;
  reportDate: string;
  device?: string;
  visitorType?: string;
  views?: number;
  advances?: number;
  exits?: number;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_step_facts", {
    p_shop_id: input.shopId,
    p_variant_id: input.variantId,
    p_step_id: input.stepId,
    p_date: input.reportDate,
    p_device: input.device ?? "all",
    p_visitor_type: input.visitorType ?? "all",
    p_views: input.views ?? 0,
    p_advances: input.advances ?? 0,
    p_exits: input.exits ?? 0,
  });
  if (error) console.error("bump_step_facts", error);
}

export async function bumpStepSliceFacts(input: {
  shopId: string;
  variantId: string;
  stepId: string;
  reportDate: string;
  device?: string;
  visitorType?: string;
  country?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  pageType?: string;
  views?: number;
  advances?: number;
  exits?: number;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_step_slice_facts", {
    p_shop_id: input.shopId,
    p_variant_id: input.variantId,
    p_step_id: input.stepId,
    p_date: input.reportDate,
    p_device: input.device ?? "all",
    p_visitor_type: input.visitorType ?? "all",
    p_country: input.country ?? "",
    p_utm_source: input.utmSource ?? "",
    p_utm_medium: input.utmMedium ?? "",
    p_utm_campaign: input.utmCampaign ?? "",
    p_page_type: input.pageType ?? "",
    p_views: input.views ?? 0,
    p_advances: input.advances ?? 0,
    p_exits: input.exits ?? 0,
  });
  if (error) console.error("bump_step_slice_facts", error);
}

export type ShopFacts = {
  impressions: number;
  unique_visitors: number;
  submits: number;
  emails_captured: number;
  sms_captured: number;
  attributed_revenue: number;
};

const EMPTY_FACTS: ShopFacts = {
  impressions: 0,
  unique_visitors: 0,
  submits: 0,
  emails_captured: 0,
  sms_captured: 0,
  attributed_revenue: 0,
};

export async function loadShopFacts(
  shopId: string,
  start: string,
  end: string,
): Promise<{ current: ShopFacts; trend: Array<ShopFacts & { date: string }> }> {
  const { data, error } = await supabase
    .from("daily_shop_facts")
    .select("report_date, impressions, unique_visitors, submits, emails_captured, sms_captured, attributed_revenue")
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
    attributed_revenue: Number(row.attributed_revenue || 0),
  }));

  const current = trend.reduce<ShopFacts>(
    (acc, day) => ({
      impressions: acc.impressions + day.impressions,
      unique_visitors: acc.unique_visitors + day.unique_visitors,
      submits: acc.submits + day.submits,
      emails_captured: acc.emails_captured + day.emails_captured,
      sms_captured: acc.sms_captured + day.sms_captured,
      attributed_revenue: acc.attributed_revenue + day.attributed_revenue,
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
      attributed_revenue: number;
    }
  >
> {
  const { data, error } = await supabase
    .from("daily_campaign_facts")
    .select("campaign_id, impressions, submits, emails_captured, sms_captured, attributed_revenue")
    .eq("shop_id", shopId)
    .gte("report_date", start)
    .lte("report_date", end);
  if (error) throw new Error(error.message);

  const totals: Record<
    string,
    { impressions: number; submits: number; emails_captured: number; sms_captured: number; attributed_revenue: number }
  > = {};
  for (const row of data ?? []) {
    const id = String(row.campaign_id);
    const current = totals[id] ?? {
      impressions: 0,
      submits: 0,
      emails_captured: 0,
      sms_captured: 0,
      attributed_revenue: 0,
    };
    current.impressions += Number(row.impressions || 0);
    current.submits += Number(row.submits || 0);
    current.emails_captured += Number(row.emails_captured || 0);
    current.sms_captured += Number(row.sms_captured || 0);
    current.attributed_revenue += Number(row.attributed_revenue || 0);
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

export type CampaignCodeIssuedRow = {
  campaignId: string;
  variantId: string;
  issued: number;
};

export async function loadCampaignCodesIssued(
  shopId: string,
  start: string,
  end: string,
  slice?: {
    sliced?: boolean;
    device?: string;
    visitorType?: string;
    campaignId?: string;
    variantId?: string;
    country?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    pageType?: string;
  },
): Promise<CampaignCodeIssuedRow[]> {
  if (slice?.sliced) {
    let query = supabase
      .from("daily_code_slice_facts")
      .select("campaign_id, variant_id, issued")
      .eq("shop_id", shopId)
      .gte("report_date", start)
      .lte("report_date", end);
    if (slice.device && slice.device !== "all") query = query.eq("device", slice.device);
    if (slice.visitorType && slice.visitorType !== "all") query = query.eq("visitor_type", slice.visitorType);
    if (slice.campaignId) query = query.eq("campaign_id", slice.campaignId);
    if (slice.variantId) query = query.eq("variant_id", slice.variantId);
    if (slice.country) query = query.eq("country", slice.country);
    if (slice.utmSource) query = query.eq("utm_source", slice.utmSource);
    if (slice.utmMedium) query = query.eq("utm_medium", slice.utmMedium);
    if (slice.utmCampaign) query = query.eq("utm_campaign", slice.utmCampaign);
    if (slice.pageType) query = query.eq("page_type", slice.pageType);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      campaignId: String(row.campaign_id),
      variantId: String(row.variant_id),
      issued: Number(row.issued || 0),
    }));
  }

  const { data, error } = await supabase
    .from("daily_variant_facts")
    .select("campaign_id, variant_id, codes_issued")
    .eq("shop_id", shopId)
    .eq("device", "all")
    .gte("report_date", start)
    .lte("report_date", end);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    campaignId: String(row.campaign_id),
    variantId: String(row.variant_id),
    issued: Number(row.codes_issued || 0),
  }));
}

export async function loadGameFacts(input: {
  shopId: string;
  start: string;
  end: string;
  device: string;
  visitorType: string;
  campaignId?: string;
  variantId?: string;
}): Promise<
  Array<{
    variantId: string;
    campaignId: string;
    impressions: number;
    gameStarts: number;
    gameCompletes: number;
    submits: number;
    emails: number;
    attributedRevenue: number;
    durationBuckets: number[];
  }>
> {
  let query = supabase
    .from("daily_game_facts")
    .select(
      "variant_id, campaign_id, impressions, game_starts, game_completes, submits, emails_captured, attributed_revenue, duration_counts",
    )
    .eq("shop_id", input.shopId)
    .eq("device", input.device)
    .eq("visitor_type", input.visitorType)
    .gte("report_date", input.start)
    .lte("report_date", input.end);
  if (input.campaignId) query = query.eq("campaign_id", input.campaignId);
  if (input.variantId) query = query.eq("variant_id", input.variantId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const byVariant = new Map<
    string,
    {
      variantId: string;
      campaignId: string;
      impressions: number;
      gameStarts: number;
      gameCompletes: number;
      submits: number;
      emails: number;
      attributedRevenue: number;
      durationBuckets: number[];
    }
  >();
  for (const row of data ?? []) {
    const variantId = String(row.variant_id);
    const current = byVariant.get(variantId) ?? {
      variantId,
      campaignId: String(row.campaign_id),
      impressions: 0,
      gameStarts: 0,
      gameCompletes: 0,
      submits: 0,
      emails: 0,
      attributedRevenue: 0,
      durationBuckets: Array(16).fill(0),
    };
    current.impressions += Number(row.impressions || 0);
    current.gameStarts += Number(row.game_starts || 0);
    current.gameCompletes += Number(row.game_completes || 0);
    current.submits += Number(row.submits || 0);
    current.emails += Number(row.emails_captured || 0);
    current.attributedRevenue += Number(row.attributed_revenue || 0);
    const buckets = Array.isArray(row.duration_counts)
      ? (row.duration_counts as number[]).map((n) => Number(n || 0))
      : Array(16).fill(0);
    while (current.durationBuckets.length < 16) current.durationBuckets.push(0);
    current.durationBuckets = current.durationBuckets.map((count, i) => count + (buckets[i] ?? 0));
    byVariant.set(variantId, current);
  }
  return [...byVariant.values()];
}

export type { SliceDetailRow };
export { sliceRowsToCampaignFacts, sliceRowsToShopFacts, sumCodesIssued };

type SliceQueryInput = {
  shopId: string;
  start: string;
  end: string;
  device?: string;
  visitorType?: string;
  campaignId?: string;
  variantId?: string;
  variantIds?: string[];
  country?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  pageType?: string;
};

export async function loadSliceDetailRows(input: SliceQueryInput): Promise<SliceDetailRow[]> {
  let query = supabase
    .from("daily_slice_facts")
    .select(
      "report_date, variant_id, campaign_id, impressions, game_starts, game_completes, submits, emails_captured, sms_captured, attributed_revenue, duration_counts",
    )
    .eq("shop_id", input.shopId)
    .gte("report_date", input.start)
    .lte("report_date", input.end);
  if (input.device && input.device !== "all") query = query.eq("device", input.device);
  if (input.visitorType && input.visitorType !== "all") query = query.eq("visitor_type", input.visitorType);
  if (input.campaignId) query = query.eq("campaign_id", input.campaignId);
  if (input.variantId) query = query.eq("variant_id", input.variantId);
  if (input.variantIds?.length) query = query.in("variant_id", input.variantIds);
  if (input.country) query = query.eq("country", input.country);
  if (input.utmSource) query = query.eq("utm_source", input.utmSource);
  if (input.utmMedium) query = query.eq("utm_medium", input.utmMedium);
  if (input.utmCampaign) query = query.eq("utm_campaign", input.utmCampaign);
  if (input.pageType) query = query.eq("page_type", input.pageType);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    reportDate: String(row.report_date),
    variantId: String(row.variant_id),
    campaignId: String(row.campaign_id),
    impressions: Number(row.impressions || 0),
    gameStarts: Number(row.game_starts || 0),
    gameCompletes: Number(row.game_completes || 0),
    submits: Number(row.submits || 0),
    emails: Number(row.emails_captured || 0),
    sms: Number(row.sms_captured || 0),
    attributedRevenue: Number(row.attributed_revenue || 0),
    durationBuckets: mergeDurationBuckets(Array(16).fill(0), row.duration_counts),
  }));
}

export async function loadSliceFacts(input: SliceQueryInput): Promise<
  Array<{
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
  }>
> {
  const byVariant = new Map<
    string,
    {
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
    }
  >();
  for (const row of await loadSliceDetailRows(input)) {
    const current = byVariant.get(row.variantId) ?? {
      variantId: row.variantId,
      campaignId: row.campaignId,
      impressions: 0,
      gameStarts: 0,
      gameCompletes: 0,
      submits: 0,
      emails: 0,
      sms: 0,
      attributedRevenue: 0,
      durationBuckets: Array(16).fill(0),
    };
    current.impressions += row.impressions;
    current.gameStarts += row.gameStarts;
    current.gameCompletes += row.gameCompletes;
    current.submits += row.submits;
    current.emails += row.emails;
    current.sms += row.sms;
    current.attributedRevenue += row.attributedRevenue;
    current.durationBuckets = mergeDurationBuckets(current.durationBuckets, row.durationBuckets);
    byVariant.set(row.variantId, current);
  }
  return [...byVariant.values()];
}

export async function loadVariantGameIds(
  shopId: string,
): Promise<Array<{ id: string; campaignId: string; name: string; primaryGameId: string | null }>> {
  const { data, error } = await supabase
    .from("variants")
    .select("id, campaign_id, name, primary_game_id")
    .eq("shop_id", shopId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    campaignId: String(row.campaign_id),
    name: String(row.name || ""),
    primaryGameId: row.primary_game_id ? String(row.primary_game_id) : null,
  }));
}

export async function loadVariantFunnels(
  shopId: string,
): Promise<Array<{ id: string; campaignId: string; name: string; primaryGameId: string | null; funnelSteps: unknown }>> {
  const { data, error } = await supabase
    .from("variants")
    .select("id, campaign_id, name, primary_game_id, funnel_steps")
    .eq("shop_id", shopId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    campaignId: String(row.campaign_id),
    name: String(row.name || ""),
    primaryGameId: row.primary_game_id ? String(row.primary_game_id) : null,
    funnelSteps: row.funnel_steps,
  }));
}

export async function loadStepFacts(input: {
  shopId: string;
  start: string;
  end: string;
  device: string;
  visitorType: string;
  variantId: string;
  sliced?: boolean;
  country?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  pageType?: string;
}): Promise<Record<string, { views: number; advances: number }>> {
  let query = input.sliced
    ? supabase
        .from("daily_step_slice_facts")
        .select("step_id, views, advances")
        .eq("shop_id", input.shopId)
        .eq("variant_id", input.variantId)
        .gte("report_date", input.start)
        .lte("report_date", input.end)
    : supabase
        .from("daily_step_facts")
        .select("step_id, views, advances")
        .eq("shop_id", input.shopId)
        .eq("variant_id", input.variantId)
        .eq("device", input.device)
        .eq("visitor_type", input.visitorType)
        .gte("report_date", input.start)
        .lte("report_date", input.end);
  if (input.sliced) {
    if (input.device && input.device !== "all") query = query.eq("device", input.device);
    if (input.visitorType && input.visitorType !== "all") query = query.eq("visitor_type", input.visitorType);
    if (input.country) query = query.eq("country", input.country);
    if (input.utmSource) query = query.eq("utm_source", input.utmSource);
    if (input.utmMedium) query = query.eq("utm_medium", input.utmMedium);
    if (input.utmCampaign) query = query.eq("utm_campaign", input.utmCampaign);
    if (input.pageType) query = query.eq("page_type", input.pageType);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const totals: Record<string, { views: number; advances: number }> = {};
  for (const row of data ?? []) {
    const id = String(row.step_id);
    const current = totals[id] ?? { views: 0, advances: 0 };
    current.views += Number(row.views || 0);
    current.advances += Number(row.advances || 0);
    totals[id] = current;
  }
  return totals;
}

export async function bumpShopOrderFacts(input: {
  shopId: string;
  reportDate: string;
  orders?: number;
  revenue?: number;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_shop_order_facts", {
    p_shop_id: input.shopId,
    p_date: input.reportDate,
    p_orders: input.orders ?? 0,
    p_revenue: input.revenue ?? 0,
  });
  if (error) console.error("bump_shop_order_facts", error);
}

export async function refreshAttributionReports(shopId: string): Promise<void> {
  const { error } = await supabase.rpc("refresh_attribution_reports", {
    p_shop_id: shopId,
  });
  if (error) console.error("refresh_attribution_reports", error);
}

export async function loadAttributedOrderRows(input: {
  shopId: string;
  start: string;
  end: string;
  campaignId?: string;
  variantId?: string;
  gameId?: string;
  country?: string;
  pageType?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  device?: string;
  visitorType?: string;
  drivenOnly?: boolean;
  limit?: number;
  offset?: number;
}): Promise<
  Array<{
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
    country: string;
    pageType: string;
    utmSource: string;
    utmMedium: string;
    utmCampaign: string;
  }>
> {
  const limit = input.limit ?? 5000;
  const offset = input.offset ?? 0;
  let query = supabase
    .from("report_attributed_orders")
    .select(
      "shopify_order_id, ordered_at, order_total, currency_code, subscriber_email, campaign_id, campaign_name, variant_id, variant_name, game_id, code_used, attribution_type, country_code, page_type, utm_source, utm_medium, utm_campaign",
    )
    .eq("shop_id", input.shopId)
    .gte("ordered_at", `${input.start}T00:00:00.000Z`)
    .lte("ordered_at", `${input.end}T23:59:59.999Z`)
    .order("ordered_at", { ascending: false });
  if (input.campaignId) query = query.eq("campaign_id", input.campaignId);
  if (input.variantId) query = query.eq("variant_id", input.variantId);
  if (input.gameId) query = query.eq("game_id", input.gameId);
  if (input.country) query = query.eq("country_code", input.country);
  if (input.pageType) query = query.eq("page_type", input.pageType);
  if (input.utmSource) query = query.eq("utm_source", input.utmSource);
  if (input.utmMedium) query = query.eq("utm_medium", input.utmMedium);
  if (input.utmCampaign) query = query.eq("utm_campaign", input.utmCampaign);
  if (input.device && input.device !== "all") query = query.eq("device", input.device);
  if (input.visitorType && input.visitorType !== "all") query = query.eq("visitor_type", input.visitorType);
  if (input.drivenOnly) query = query.eq("attribution_type", "code");
  query = query.range(offset, offset + limit - 1);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    shopifyOrderId: String(row.shopify_order_id),
    orderedAt: String(row.ordered_at),
    orderTotal: Number(row.order_total || 0),
    currencyCode: String(row.currency_code || ""),
    subscriberEmail: String(row.subscriber_email || ""),
    campaignId: row.campaign_id ? String(row.campaign_id) : "",
    campaignName: String(row.campaign_name || ""),
    variantId: row.variant_id ? String(row.variant_id) : "",
    variantName: String(row.variant_name || ""),
    gameId: String(row.game_id || ""),
    codeUsed: String(row.code_used || ""),
    attributionType: row.attribution_type === "code" ? "code" : "signup_window",
    country: String(row.country_code || ""),
    pageType: String(row.page_type || ""),
    utmSource: String(row.utm_source || ""),
    utmMedium: String(row.utm_medium || ""),
    utmCampaign: String(row.utm_campaign || ""),
  }));
}

type ReportSliceInput = {
  device?: string;
  visitorType?: string;
  campaignId?: string;
  variantId?: string;
  variantIds?: string[];
  country?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  pageType?: string;
};

export async function loadLtvFacts(input: {
  shopId: string;
  start: string;
  end: string;
  campaignId?: string;
  variantId?: string;
  gameId?: string;
  device?: string;
  visitorType?: string;
  country?: string;
  pageType?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}): Promise<
  Array<{
    captureMonth: string;
    campaignId: string;
    campaignName: string;
    gameId: string;
    subscribers: number;
    orders: number;
    revenue: number;
  }>
> {
  let query = supabase
    .from("report_ltv_facts")
    .select("capture_month, campaign_id, campaign_name, variant_id, game_id, subscribers, orders, revenue")
    .eq("shop_id", input.shopId)
    .gte("capture_month", `${input.start.slice(0, 7)}-01`)
    .lte("capture_month", input.end)
    .order("capture_month", { ascending: false });
  if (input.campaignId) query = query.eq("campaign_id", input.campaignId);
  if (input.variantId) query = query.eq("variant_id", input.variantId);
  if (input.gameId) query = query.eq("game_id", input.gameId);
  if (input.device && input.device !== "all") query = query.eq("device", input.device);
  if (input.visitorType && input.visitorType !== "all") query = query.eq("visitor_type", input.visitorType);
  if (input.country) query = query.eq("country_code", input.country);
  if (input.pageType) query = query.eq("page_type", input.pageType);
  if (input.utmSource) query = query.eq("utm_source", input.utmSource);
  if (input.utmMedium) query = query.eq("utm_medium", input.utmMedium);
  if (input.utmCampaign) query = query.eq("utm_campaign", input.utmCampaign);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    captureMonth: String(row.capture_month).slice(0, 7),
    campaignId: String(row.campaign_id || ""),
    campaignName: String(row.campaign_name || ""),
    gameId: String(row.game_id || ""),
    subscribers: Number(row.subscribers || 0),
    orders: Number(row.orders || 0),
    revenue: Number(row.revenue || 0),
  }));
}

export async function loadCodeFacts(
  input: {
    shopId: string;
    start: string;
    end: string;
    sliced?: boolean;
  } & ReportSliceInput,
): Promise<Array<{ rewardId: string; issued: number; redeemed: number; revenue: number }>> {
  if (input.sliced && input.variantIds && input.variantIds.length === 0) return [];
  let query = input.sliced
    ? supabase
        .from("daily_code_slice_facts")
        .select("reward_id, issued, redeemed, revenue")
        .eq("shop_id", input.shopId)
        .gte("report_date", input.start)
        .lte("report_date", input.end)
    : supabase
        .from("daily_code_facts")
        .select("reward_id, issued, redeemed, revenue")
        .eq("shop_id", input.shopId)
        .gte("report_date", input.start)
        .lte("report_date", input.end);
  if (input.sliced) {
    if (input.device && input.device !== "all") query = query.eq("device", input.device);
    if (input.visitorType && input.visitorType !== "all") query = query.eq("visitor_type", input.visitorType);
    if (input.campaignId) query = query.eq("campaign_id", input.campaignId);
    if (input.variantId) query = query.eq("variant_id", input.variantId);
    else if (input.variantIds?.length) query = query.in("variant_id", input.variantIds);
    if (input.country) query = query.eq("country", input.country);
    if (input.utmSource) query = query.eq("utm_source", input.utmSource);
    if (input.utmMedium) query = query.eq("utm_medium", input.utmMedium);
    if (input.utmCampaign) query = query.eq("utm_campaign", input.utmCampaign);
    if (input.pageType) query = query.eq("page_type", input.pageType);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    rewardId: String(row.reward_id),
    issued: Number(row.issued || 0),
    redeemed: Number(row.redeemed || 0),
    revenue: Number(row.revenue || 0),
  }));
}

export async function loadShopOrderTotals(
  shopId: string,
  start: string,
  end: string,
): Promise<{ orders: number; revenue: number }> {
  const { data, error } = await supabase
    .from("daily_shop_order_facts")
    .select("orders, revenue")
    .eq("shop_id", shopId)
    .gte("report_date", start)
    .lte("report_date", end);
  if (error) throw new Error(error.message);
  let orders = 0;
  let revenue = 0;
  for (const row of data ?? []) {
    orders += Number(row.orders || 0);
    revenue += Number(row.revenue || 0);
  }
  return { orders, revenue };
}

export async function bumpAnswerFacts(input: {
  shopId: string;
  variantId: string;
  stepId: string;
  answerKey: string;
  reportDate: string;
  questionKey?: string;
  count?: number;
  submits?: number;
  revenue?: number;
  device?: string;
  visitorType?: string;
  country?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  pageType?: string;
}): Promise<void> {
  const { error } = await supabase.rpc("bump_answer_facts", {
    p_shop_id: input.shopId,
    p_variant_id: input.variantId,
    p_step_id: input.stepId,
    p_answer_key: input.answerKey,
    p_date: input.reportDate,
    p_question_key: input.questionKey ?? "",
    p_count: input.count ?? 0,
    p_submits: input.submits ?? 0,
    p_revenue: input.revenue ?? 0,
  });
  if (error) console.error("bump_answer_facts", error);
  const { error: sliceError } = await supabase.rpc("bump_answer_slice_facts", {
    p_shop_id: input.shopId,
    p_variant_id: input.variantId,
    p_step_id: input.stepId,
    p_answer_key: input.answerKey,
    p_date: input.reportDate,
    p_question_key: input.questionKey ?? "",
    p_device: input.device ?? "all",
    p_visitor_type: input.visitorType ?? "all",
    p_country: input.country ?? "",
    p_utm_source: input.utmSource ?? "",
    p_utm_medium: input.utmMedium ?? "",
    p_utm_campaign: input.utmCampaign ?? "",
    p_page_type: input.pageType ?? "",
    p_count: input.count ?? 0,
    p_submits: input.submits ?? 0,
    p_revenue: input.revenue ?? 0,
  });
  if (sliceError) console.error("bump_answer_slice_facts", sliceError);
}

export async function loadVariantAnswerQuestions(
  shopId: string,
  variantId: string,
): Promise<unknown> {
  const { data, error } = await supabase
    .from("variants")
    .select("answer_questions")
    .eq("shop_id", shopId)
    .eq("id", variantId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.answer_questions;
}

export async function loadVariantQuestions(
  shopId: string,
): Promise<
  Array<{
    id: string;
    campaignId: string;
    name: string;
    primaryGameId: string | null;
    answerQuestions: unknown;
  }>
> {
  const { data, error } = await supabase
    .from("variants")
    .select("id, campaign_id, name, primary_game_id, answer_questions")
    .eq("shop_id", shopId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    campaignId: String(row.campaign_id),
    name: String(row.name || ""),
    primaryGameId: row.primary_game_id ? String(row.primary_game_id) : null,
    answerQuestions: row.answer_questions,
  }));
}

export async function loadAnswerFacts(
  input: {
    shopId: string;
    start: string;
    end: string;
    sliced?: boolean;
  } & ReportSliceInput,
): Promise<
  Array<{
    variantId: string;
    stepId: string;
    questionKey: string;
    answerKey: string;
    count: number;
    submits: number;
    attributedRevenue: number;
  }>
> {
  if (input.variantIds && input.variantIds.length === 0) return [];
  const columns = "variant_id, step_id, question_key, answer_key, count, submits, attributed_revenue";
  let query = input.sliced
    ? supabase
        .from("daily_answer_slice_facts")
        .select(columns)
        .eq("shop_id", input.shopId)
        .gte("report_date", input.start)
        .lte("report_date", input.end)
    : supabase
        .from("answer_facts")
        .select(columns)
        .eq("shop_id", input.shopId)
        .gte("report_date", input.start)
        .lte("report_date", input.end);
  if (input.variantId) query = query.eq("variant_id", input.variantId);
  else if (input.variantIds?.length) query = query.in("variant_id", input.variantIds);
  if (input.sliced) {
    if (input.device && input.device !== "all") query = query.eq("device", input.device);
    if (input.visitorType && input.visitorType !== "all") query = query.eq("visitor_type", input.visitorType);
    if (input.country) query = query.eq("country", input.country);
    if (input.utmSource) query = query.eq("utm_source", input.utmSource);
    if (input.utmMedium) query = query.eq("utm_medium", input.utmMedium);
    if (input.utmCampaign) query = query.eq("utm_campaign", input.utmCampaign);
    if (input.pageType) query = query.eq("page_type", input.pageType);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const byAnswer = new Map<
    string,
    {
      variantId: string;
      stepId: string;
      questionKey: string;
      answerKey: string;
      count: number;
      submits: number;
      attributedRevenue: number;
    }
  >();
  for (const row of data ?? []) {
    const questionKey = String(row.question_key || row.step_id);
    const answerKey = String(row.answer_key);
    const key = `${questionKey}:${answerKey}`;
    const current = byAnswer.get(key) ?? {
      variantId: String(row.variant_id),
      stepId: String(row.step_id),
      questionKey,
      answerKey,
      count: 0,
      submits: 0,
      attributedRevenue: 0,
    };
    current.count += Number(row.count || 0);
    current.submits += Number(row.submits || 0);
    current.attributedRevenue += Number(row.attributed_revenue || 0);
    byAnswer.set(key, current);
  }
  return [...byAnswer.values()];
}

