import supabase from "../db.server";
import { DEFAULT_AUTO_DELAY, pickAutoDelay } from "./auto-delay";
import { bustCampaignsCache } from "./delivery";
import { parseShopExtraSettings, shopExtraSettingsPatch } from "./shop-settings";
import { clearShopCache } from "./shop.server";

export async function refreshAutoDelay(shopId: string): Promise<number> {
  const { data, error } = await supabase
    .from("daily_delay_facts")
    .select("delay_seconds, impressions, submits")
    .eq("shop_id", shopId);
  if (error) throw new Error(error.message);
  const totals = new Map<number, { seconds: number; impressions: number; submits: number }>();
  for (const row of data ?? []) {
    const seconds = Number(row.delay_seconds);
    const current = totals.get(seconds) ?? { seconds, impressions: 0, submits: 0 };
    current.impressions += Number(row.impressions || 0);
    current.submits += Number(row.submits || 0);
    totals.set(seconds, current);
  }
  const chosen = pickAutoDelay([...totals.values()]);
  if (chosen == null) return DEFAULT_AUTO_DELAY;
  const { data: shop } = await supabase.from("shops").select("settings").eq("id", shopId).maybeSingle();
  const extra = parseShopExtraSettings(shop?.settings);
  const settings =
    shop?.settings && typeof shop.settings === "object" ? { ...(shop.settings as Record<string, unknown>) } : {};
  const next = { ...settings, ...shopExtraSettingsPatch({ ...extra, autoDelaySeconds: chosen }) };
  const { error: updateError } = await supabase.from("shops").update({ settings: next }).eq("id", shopId);
  if (updateError) throw new Error(updateError.message);
  clearShopCache();
  bustCampaignsCache(shopId);
  return chosen;
}

export async function ensureDelayOptimizeJob(input: {
  shopId: string;
  shopDomain: string;
  runAfter?: Date;
}): Promise<void> {
  const { data, error } = await supabase
    .from("sync_jobs")
    .select("id")
    .eq("shop_id", input.shopId)
    .eq("type", "delay_optimize")
    .eq("status", "queued")
    .limit(1);
  if (error) throw new Error(error.message);
  if (data?.length) return;
  const { enqueueJob } = await import("./jobs.server");
  await enqueueJob({
    shopId: input.shopId,
    shopDomain: input.shopDomain,
    type: "delay_optimize",
    runAfter: (input.runAfter ?? new Date()).toISOString(),
  });
}
