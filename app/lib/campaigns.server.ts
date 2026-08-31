import supabase from "../db.server";
import { bustCampaignsCache } from "./delivery";
import {
  DEFAULT_CAMPAIGN_CONFIG,
  type CampaignConfig,
  type CampaignRecord,
  type CampaignStatus,
  type TemplateRecord,
} from "./types";
import { campaignTriggers, type Trigger } from "./triggers";

function mergeConfig(raw: unknown): CampaignConfig {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<CampaignConfig>;
  const holdoutRaw = Number(value.holdoutPercent ?? DEFAULT_CAMPAIGN_CONFIG.holdoutPercent);
  const holdoutPercent = Number.isFinite(holdoutRaw)
    ? Math.min(50, Math.max(0, holdoutRaw))
    : DEFAULT_CAMPAIGN_CONFIG.holdoutPercent;
  return {
    ...DEFAULT_CAMPAIGN_CONFIG,
    ...value,
    holdoutPercent,
    trigger: { ...DEFAULT_CAMPAIGN_CONFIG.trigger, ...(value.trigger || {}) },
    design: { ...DEFAULT_CAMPAIGN_CONFIG.design, ...(value.design || {}) },
  };
}

function toCampaign(row: Record<string, unknown>): CampaignRecord {
  return {
    id: String(row.id),
    shop_id: String(row.shop_id),
    template_id: (row.template_id as string) ?? null,
    name: String(row.name),
    status: (row.status as CampaignStatus) || "draft",
    config: mergeConfig(row.config),
    published_at: (row.published_at as string) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    triggers: campaignTriggers({
      triggers: row.triggers,
      config: mergeConfig(row.config),
    }),
  };
}

function toTemplate(row: Record<string, unknown>): TemplateRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    category: String(row.category),
    description: (row.description as string) ?? null,
    default_config: mergeConfig(row.default_config),
  };
}

export async function listTemplates(): Promise<TemplateRecord[]> {
  const { data, error } = await supabase
    .from("templates")
    .select("*")
    .is("shop_id", null)
    .eq("is_published", true)
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => toTemplate(row as Record<string, unknown>));
}

export async function getTemplate(id: string): Promise<TemplateRecord | null> {
  const { data } = await supabase.from("templates").select("*").eq("id", id).maybeSingle();
  return data ? toTemplate(data as Record<string, unknown>) : null;
}

export async function listCampaigns(shopId: string): Promise<CampaignRecord[]> {
  const { data, error } = await supabase
    .from("campaigns")
    .select("*")
    .eq("shop_id", shopId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => toCampaign(row as Record<string, unknown>));
}

export async function getCampaign(
  shopId: string,
  campaignId: string,
): Promise<CampaignRecord | null> {
  const { data } = await supabase
    .from("campaigns")
    .select("*")
    .eq("shop_id", shopId)
    .eq("id", campaignId)
    .maybeSingle();
  return data ? toCampaign(data as Record<string, unknown>) : null;
}

export async function listPublishedCampaigns(shopId: string): Promise<CampaignRecord[]> {
  const { data, error } = await supabase
    .from("campaigns")
    .select("*")
    .eq("shop_id", shopId)
    .eq("status", "published")
    .order("published_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => toCampaign(row as Record<string, unknown>));
}

export async function createCampaign(input: {
  shopId: string;
  templateId?: string | null;
  name: string;
  config?: CampaignConfig;
}): Promise<CampaignRecord> {
  let config = input.config ?? DEFAULT_CAMPAIGN_CONFIG;
  if (input.templateId) {
    const template = await getTemplate(input.templateId);
    if (template) config = template.default_config;
  }

  const { data, error } = await supabase
    .from("campaigns")
    .insert({
      shop_id: input.shopId,
      template_id: input.templateId ?? null,
      name: input.name,
      status: "draft",
      config,
      triggers: campaignTriggers({ config }),
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Failed to create campaign");
  bustCampaignsCache(input.shopId);
  return toCampaign(data as Record<string, unknown>);
}

export async function updateCampaign(
  shopId: string,
  campaignId: string,
  patch: {
    name?: string;
    config?: CampaignConfig;
    status?: CampaignStatus;
    triggers?: Trigger[];
  },
): Promise<CampaignRecord> {
  const next: Record<string, unknown> = {};
  if (patch.name) next.name = patch.name;
  if (patch.config) next.config = patch.config;
  if (patch.triggers) next.triggers = patch.triggers;
  if (patch.status) {
    next.status = patch.status;
    if (patch.status === "published") next.published_at = new Date().toISOString();
    if (patch.status === "paused") next.paused_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("campaigns")
    .update(next)
    .eq("shop_id", shopId)
    .eq("id", campaignId)
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Failed to update campaign");
  bustCampaignsCache(shopId);
  return toCampaign(data as Record<string, unknown>);
}

export async function deleteCampaign(shopId: string, campaignId: string) {
  const { error } = await supabase
    .from("campaigns")
    .delete()
    .eq("shop_id", shopId)
    .eq("id", campaignId);
  if (error) throw new Error(error.message);
  bustCampaignsCache(shopId);
}
