import supabase from "../db.server";
import { parseShopExtraSettings } from "./shop-settings";
import { deleteShopifyDiscountCode } from "./shopify-discounts.server";

const CLEANUP_BATCH = 50;
export const CODE_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function listAllSubscribersForExport(
  shopId: string,
  limit = 10_000,
  offset = 0,
) {
  const { data, error } = await supabase
    .from("subscribers")
    .select("email, phone, created_at")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    email: row.email ? String(row.email) : null,
    phone: row.phone ? String(row.phone) : null,
    created_at: String(row.created_at),
  }));
}

export async function deleteAllSubscribers(shopId: string): Promise<number> {
  await supabase.from("issued_codes").update({ subscriber_id: null }).eq("shop_id", shopId);
  await supabase.from("attributed_orders").update({ subscriber_id: null }).eq("shop_id", shopId);
  const { clearAllReportEmails } = await import("./gdpr.server");
  await clearAllReportEmails(shopId);
  const { data, error } = await supabase.from("subscribers").delete().eq("shop_id", shopId).select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

export async function cleanupExpiredUnredeemedDiscounts(input: {
  shopId: string;
  shopDomain: string;
}): Promise<number> {
  const { data, error } = await supabase
    .from("issued_codes")
    .select("id, shopify_discount_id")
    .eq("shop_id", input.shopId)
    .is("redeemed_at", null)
    .is("cleaned_at", null)
    .not("shopify_discount_id", "is", null)
    .lt("expires_at", new Date().toISOString())
    .limit(CLEANUP_BATCH);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length === 0) return 0;

  const { unauthenticated } = await import("../shopify.server");
  const { admin } = await unauthenticated.admin(input.shopDomain);
  let cleaned = 0;
  for (const row of rows) {
    const discountId = String(row.shopify_discount_id || "");
    if (discountId) {
      const ok = await deleteShopifyDiscountCode(admin, discountId);
      if (!ok) continue;
    }
    const { error: markError } = await supabase
      .from("issued_codes")
      .update({
        shopify_discount_id: null,
        cleaned_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("shop_id", input.shopId);
    if (markError) throw new Error(markError.message);
    cleaned += 1;
  }
  return cleaned;
}

export async function deleteSubscribersPastRetention(shopId: string, settingsRaw: unknown): Promise<number> {
  const extra = parseShopExtraSettings(settingsRaw);
  if (!extra.subscriberRetentionDays) return 0;
  const cutoff = new Date(Date.now() - extra.subscriberRetentionDays * 86400000).toISOString();
  const { data, error } = await supabase
    .from("subscribers")
    .delete()
    .eq("shop_id", shopId)
    .lt("created_at", cutoff)
    .select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

export async function runShopHousekeeping(input: {
  shopId: string;
  shopDomain: string;
  settingsRaw: unknown;
}): Promise<void> {
  const extra = parseShopExtraSettings(input.settingsRaw);
  if (extra.deleteExpiredCodes) {
    await cleanupExpiredUnredeemedDiscounts({
      shopId: input.shopId,
      shopDomain: input.shopDomain,
    });
  }
  await deleteSubscribersPastRetention(input.shopId, input.settingsRaw);
}

export async function ensureCodeCleanupJob(input: {
  shopId: string;
  shopDomain: string;
  settingsRaw?: unknown;
  runAfter?: Date;
}): Promise<void> {
  if (input.settingsRaw !== undefined) {
    const extra = parseShopExtraSettings(input.settingsRaw);
    if (!extra.deleteExpiredCodes) return;
  }
  const { data, error } = await supabase
    .from("sync_jobs")
    .select("id")
    .eq("shop_id", input.shopId)
    .eq("type", "code_cleanup")
    .eq("status", "queued")
    .limit(1);
  if (error) throw new Error(error.message);
  if (data?.length) return;
  const { enqueueJob } = await import("./jobs.server");
  await enqueueJob({
    shopId: input.shopId,
    shopDomain: input.shopDomain,
    type: "code_cleanup",
    runAfter: (input.runAfter ?? new Date()).toISOString(),
  });
}
