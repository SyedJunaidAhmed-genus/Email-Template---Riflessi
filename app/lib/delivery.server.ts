import supabase from "../db.server";
import { listPublishedCampaigns } from "./campaigns.server";
import {
  bustCampaignsCache,
  campaignsPayloadCache,
  currentAppVersion,
  resolveAppVersion,
  resolveDelivery,
  shopMerchantPausePatch,
  shopOpsDisablePatch,
  type DeliveryDecision,
} from "./delivery";
import type { PopupDocument } from "@email-popup/schema";
import type { CampaignRecord, ShopRecord } from "./types";
import type { Targeting } from "./targeting";
import { storefrontCampaignConfig } from "./proxy-contract";
import { firstVariantForCampaign, listTrafficVariants } from "./variants.server";
import { composeEmailConsentText, composeSmsConsentText, parseLegalSettings } from "./compliance";
import { parseShopExtraSettings } from "./shop-settings";
import { clearShopCache } from "./shop.server";

export type TrafficVariantPayload = {
  id: string;
  weight: number;
  document?: PopupDocument;
};

export type CampaignsEligibility = {
  enabled: boolean;
  timezone: string;
  shopTimezone: string;
  appVersion: string;
  country?: string;
  currency: string;
  useShadowDom: boolean;
  campaigns: Array<{
    id: string;
    name: string;
    holdoutPercent: number;
    targeting?: Targeting;
    frequency: {
      reshowAfterCloseDays: number;
      suppressIfAnyPopupSeenDays: number;
      preloadImages: boolean;
    };
    triggers: CampaignRecord["triggers"];
    config: Omit<CampaignRecord["config"], "discountCode" | "successMessage">;
    variants: TrafficVariantPayload[];
  }>;
  consent?: { smsText: string; emailText: string };
  signupHook?: string;
  autoDelaySeconds?: number | null;
};

async function readKillSwitch(): Promise<{
  globalDisabled: boolean;
  pinnedAppVersion: string | null;
}> {
  const { data, error } = await supabase
    .from("kill_switch")
    .select("global_disabled, pinned_app_version")
    .eq("id", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return {
    globalDisabled: Boolean(data?.global_disabled),
    pinnedAppVersion: (data?.pinned_app_version as string) ?? null,
  };
}

async function mapCampaigns(shopId: string, rows: CampaignRecord[]) {
  return Promise.all(
    rows.slice(0, 3).map(async (campaign) => {
      const raw = Number(campaign.config.holdoutPercent);
      const holdoutPercent = Number.isFinite(raw) ? Math.min(50, Math.max(0, raw)) : 5;
      let variants: TrafficVariantPayload[] = await listTrafficVariants(shopId, campaign.id);
      if (variants.length === 0) {
        const first = await firstVariantForCampaign(shopId, campaign.id);
        variants = first
          ? [{ id: first.id, weight: first.traffic_weight, document: first.document }]
          : [{ id: campaign.id, weight: 100 }];
      }
      return {
        id: campaign.id,
        name: campaign.name,
        holdoutPercent,
        targeting: campaign.targeting,
        frequency: campaign.frequency,
        triggers: campaign.triggers,
        config: storefrontCampaignConfig({ ...campaign.config }),
        variants,
      };
    }),
  );
}

export async function getCampaignsEligibility(
  shop: ShopRecord,
  extras: { country?: string } = {},
): Promise<CampaignsEligibility> {
  const cached = campaignsPayloadCache.get(shop.id) as CampaignsEligibility | undefined;
  if (cached) {
    return extras.country ? { ...cached, country: extras.country } : cached;
  }

  const { globalDisabled, pinnedAppVersion } = await readKillSwitch();
  const gate: DeliveryDecision = resolveDelivery({
    globalDisabled,
    shopDisabled: Boolean(shop.popups_disabled),
    merchantPaused: Boolean(shop.popups_paused_by_merchant),
  });

  let campaigns: CampaignsEligibility["campaigns"] = [];
  const legal = parseLegalSettings(shop.settings);
  if (gate.enabled && shop.billing_plan_name) {
    campaigns = await mapCampaigns(shop.id, await listPublishedCampaigns(shop.id));
  }

  const extra = parseShopExtraSettings(shop.settings);
  const payload: CampaignsEligibility = {
    enabled: gate.enabled,
    timezone: shop.iana_timezone,
    shopTimezone: shop.iana_timezone,
    currency: shop.currency_code || "USD",
    useShadowDom: shop.settings.use_shadow_dom === true,
    appVersion: resolveAppVersion({
      shopPin: shop.pinned_app_version,
      globalPin: pinnedAppVersion,
      current: currentAppVersion(),
    }),
    campaigns,
    consent: {
      smsText: composeSmsConsentText(legal),
      emailText: composeEmailConsentText(legal),
    },
    signupHook: extra.signupHook || undefined,
    autoDelaySeconds: extra.autoDelaySeconds,
  };
  if (extras.country) payload.country = extras.country;
  campaignsPayloadCache.set(shop.id, { ...payload, country: undefined });
  return payload;
}

export async function setGlobalKillSwitch(input: {
  disabled: boolean;
  reason: string | null;
  updatedBy: string;
}): Promise<void> {
  const { error } = await supabase
    .from("kill_switch")
    .update({
      global_disabled: input.disabled,
      reason: input.reason,
      updated_by: input.updatedBy,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) throw new Error(error.message);
  bustCampaignsCache();
}

export async function setShopPopupsDisabled(input: {
  shopId: string;
  disabled: boolean;
  reason: string | null;
}): Promise<void> {
  const patch = shopOpsDisablePatch({
    disabled: input.disabled,
    reason: input.reason,
    at: new Date().toISOString(),
  });
  const { error } = await supabase.from("shops").update(patch).eq("id", input.shopId);
  if (error) throw new Error(error.message);
  clearShopCache();
  bustCampaignsCache(input.shopId);
}

export async function setShopMerchantPause(input: {
  shopId: string;
  paused: boolean;
  by: string | null;
}): Promise<void> {
  const patch = shopMerchantPausePatch({
    paused: input.paused,
    by: input.by,
    at: new Date().toISOString(),
  });
  const { error } = await supabase.from("shops").update(patch).eq("id", input.shopId);
  if (error) throw new Error(error.message);
  clearShopCache();
  bustCampaignsCache(input.shopId);
}

export async function setShopPinnedVersion(input: {
  shopId: string;
  pinnedAppVersion: string | null;
}): Promise<void> {
  const { error } = await supabase
    .from("shops")
    .update({ pinned_app_version: input.pinnedAppVersion })
    .eq("id", input.shopId);
  if (error) throw new Error(error.message);
  clearShopCache();
  bustCampaignsCache(input.shopId);
}

export async function setGlobalPinnedVersion(input: {
  pinnedAppVersion: string | null;
  updatedBy: string;
}): Promise<void> {
  const { error } = await supabase
    .from("kill_switch")
    .update({
      pinned_app_version: input.pinnedAppVersion,
      updated_by: input.updatedBy,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) throw new Error(error.message);
  bustCampaignsCache();
}
