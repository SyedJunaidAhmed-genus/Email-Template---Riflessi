import supabase from "../db.server";
import { parseShopExtraSettings } from "./shop-settings";

export async function listAllSubscribersForExport(shopId: string, limit = 10_000) {
  const { data, error } = await supabase
    .from("subscribers")
    .select("email, phone, created_at")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .limit(limit);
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

export async function deleteExpiredUnredeemedCodes(shopId: string): Promise<number> {
  const { data, error } = await supabase
    .from("issued_codes")
    .delete()
    .eq("shop_id", shopId)
    .is("redeemed_at", null)
    .lt("expires_at", new Date().toISOString())
    .select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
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

export async function runShopHousekeeping(shopId: string, settingsRaw: unknown): Promise<void> {
  const extra = parseShopExtraSettings(settingsRaw);
  if (extra.deleteExpiredCodes) await deleteExpiredUnredeemedCodes(shopId);
  await deleteSubscribersPastRetention(shopId, settingsRaw);
}
