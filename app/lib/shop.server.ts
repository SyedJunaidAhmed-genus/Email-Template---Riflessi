import type { Session } from "@shopify/shopify-api";
import supabase from "../db.server";
import { bustCampaignsCache } from "./delivery";
import { DEFAULT_SETTINGS, type ShopRecord, type ShopSettings } from "./types";
import { parseLegalSettings, legalSettingsPatch } from "./compliance";
import { parseShopifyTagSettings, shopifyTagSettingsPatch } from "./shopify-tags";
import { parseShopExtraSettings, shopExtraSettingsPatch } from "./shop-settings";
import { clearSessionCache } from "./session-storage.server";
import { cacheMayStore } from "./cache-generation";

const SHOP_CACHE_MS = 8_000;
const shopCache = new Map<string, { shop: ShopRecord; storedAt: number }>();
let shopGeneration = 0;

export function clearShopCache() {
  shopGeneration += 1;
  shopCache.clear();
}

function rememberShop(domain: string, shop: ShopRecord, generation: number) {
  if (!cacheMayStore(generation, shopGeneration)) return;
  shopCache.set(domain, { shop, storedAt: Date.now() });
}

export async function upsertShopFromSession(session: Session): Promise<ShopRecord> {
  const generation = shopGeneration;
  const cached = shopCache.get(session.shop);
  if (cached && Date.now() - cached.storedAt < SHOP_CACHE_MS && cacheMayStore(generation, shopGeneration)) {
    return cached.shop;
  }

  const { data: existing } = await supabase
    .from("shops")
    .select("*")
    .eq("shop_domain", session.shop)
    .maybeSingle();

  if (existing) {
    if (existing.uninstalled_at) {
      await supabase
        .from("shops")
        .update({ uninstalled_at: null, bootstrap_status: "pending" })
        .eq("id", existing.id);
      clearShopCache();
      return normalizeShop(existing);
    }
    const shop = normalizeShop(existing);
    rememberShop(session.shop, shop, generation);
    return shop;
  }

  const { data, error } = await supabase
    .from("shops")
    .insert({
      shop_domain: session.shop,
      myshopify_domain: session.shop,
      settings: DEFAULT_SETTINGS,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create shop");
  }
  const shop = normalizeShop(data);
  rememberShop(session.shop, shop, generation);
  return shop;
}

export async function getShopByDomain(shopDomain: string): Promise<ShopRecord | null> {
  const { data } = await supabase
    .from("shops")
    .select("*")
    .eq("shop_domain", shopDomain)
    .maybeSingle();
  return data ? normalizeShop(data) : null;
}

export async function getShopById(id: string): Promise<ShopRecord | null> {
  const { data } = await supabase.from("shops").select("*").eq("id", id).maybeSingle();
  return data ? normalizeShop(data) : null;
}

export async function getOrCreateShop(shopDomain: string): Promise<ShopRecord> {
  const existing = await getShopByDomain(shopDomain);
  if (existing) return existing;

  const { data, error } = await supabase
    .from("shops")
    .insert({
      shop_domain: shopDomain,
      myshopify_domain: shopDomain,
      settings: DEFAULT_SETTINGS,
    })
    .select("*")
    .single();

  if (error || !data) {
    const raced = await getShopByDomain(shopDomain);
    if (raced) return raced;
    throw new Error(error?.message || "Failed to create shop");
  }
  return normalizeShop(data);
}

export async function updateShopPlan(
  shopDomain: string,
  planName: string,
  subscriptionId?: string,
) {
  await supabase
    .from("shops")
    .update({
      billing_plan_name: planName,
      ...(subscriptionId ? { subscription_id: subscriptionId } : {}),
    })
    .eq("shop_domain", shopDomain);
  clearShopCache();
}

export async function clearShopPlan(shopDomain: string) {
  await supabase
    .from("shops")
    .update({ billing_plan_name: null, subscription_id: null })
    .eq("shop_domain", shopDomain);
  clearShopCache();
}

export async function markShopUninstalled(shopDomain: string) {
  const { error: shopError } = await supabase
    .from("shops")
    .update({ uninstalled_at: new Date().toISOString() })
    .eq("shop_domain", shopDomain);
  if (shopError) throw new Error(shopError.message);
  const { error: sessionError } = await supabase
    .from("shopify_sessions")
    .delete()
    .eq("shop", shopDomain);
  if (sessionError) throw new Error(sessionError.message);
  clearShopCache();
  clearSessionCache();
}

export async function deleteShopData(shopDomain: string) {
  const shop = await getShopByDomain(shopDomain);
  if (shop) {
    const { error } = await supabase.from("shops").delete().eq("id", shop.id);
    if (error) throw new Error(error.message);
  }
  const { error } = await supabase.from("shopify_sessions").delete().eq("shop", shopDomain);
  if (error) throw new Error(error.message);
  clearShopCache();
  clearSessionCache();
}

export async function updateShopSettings(shopId: string, settings: ShopSettings): Promise<void> {
  const { error } = await supabase.from("shops").update({ settings }).eq("id", shopId);
  if (error) throw new Error(error.message);
  clearShopCache();
  bustCampaignsCache(shopId);
}

export async function updateShopTimezone(shopId: string, ianaTimezone: string): Promise<void> {
  const { error } = await supabase.from("shops").update({ iana_timezone: ianaTimezone }).eq("id", shopId);
  if (error) throw new Error(error.message);
  clearShopCache();
}

function normalizeShop(row: Record<string, unknown>): ShopRecord {
  return {
    id: String(row.id),
    shop_domain: String(row.shop_domain),
    shopify_shop_id: (row.shopify_shop_id as string) ?? null,
    name: (row.name as string) ?? null,
    currency_code: String(row.currency_code || "USD"),
    iana_timezone: String(row.iana_timezone || "UTC"),
    bootstrap_status: String(row.bootstrap_status || "ready"),
    billing_plan_name: (row.billing_plan_name as string) ?? null,
    subscription_id: (row.subscription_id as string) ?? null,
    settings: {
      ...DEFAULT_SETTINGS,
      ...((row.settings as ShopSettings) || {}),
      ...shopifyTagSettingsPatch(parseShopifyTagSettings(row.settings)),
      ...legalSettingsPatch(parseLegalSettings(row.settings)),
      ...shopExtraSettingsPatch(parseShopExtraSettings(row.settings)),
    },
    popups_disabled: Boolean(row.popups_disabled),
    popups_paused_by_merchant: Boolean(row.popups_paused_by_merchant),
    popups_paused_at: (row.popups_paused_at as string) ?? null,
    popups_paused_by: (row.popups_paused_by as string) ?? null,
    pinned_app_version: (row.pinned_app_version as string) ?? null,
  };
}
