import supabase from "../db.server";
import { bustCampaignsCache } from "./delivery";
import { starterPopupDocument } from "./editor-document";
import { applyDefaultLogo, parseShopExtraSettings } from "./shop-settings";
import { isSkeletonId, skeletonDocument } from "./skeletons";
import { isSkinId, skinnedDocument } from "./skins";
import { editorWorkingDocument } from "./editor-persist";
import { primaryGameIdFromDocument } from "./primary-game";
import { funnelStepsFromDocument } from "./funnel";
import { questionsFromDocument } from "./answers";
import type { PopupDocument } from "@email-popup/schema";
import { validatePopupDocument } from "@email-popup/schema";

export type VariantRow = {
  id: string;
  shop_id: string;
  campaign_id: string;
  name: string;
  document: PopupDocument;
  traffic_weight: number;
  status: string;
};

function asDocument(raw: unknown, id: string, name: string): PopupDocument {
  const checked = validatePopupDocument(raw);
  if (checked.ok) return checked.document;
  return starterPopupDocument(id, name);
}

export async function getVariant(shopId: string, variantId: string): Promise<VariantRow | null> {
  const { data, error } = await supabase
    .from("variants")
    .select("id, shop_id, campaign_id, name, document, traffic_weight, status")
    .eq("shop_id", shopId)
    .eq("id", variantId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    id: String(data.id),
    shop_id: String(data.shop_id),
    campaign_id: String(data.campaign_id),
    name: String(data.name),
    document: asDocument(data.document, String(data.id), String(data.name)),
    traffic_weight: Number(data.traffic_weight || 100),
    status: String(data.status || "active"),
  };
}

export async function getOrCreateDefaultVariant(input: {
  shopId: string;
  campaignId: string;
  name: string;
}): Promise<VariantRow> {
  const { data: existing, error } = await supabase
    .from("variants")
    .select("id, shop_id, campaign_id, name, document, traffic_weight, status")
    .eq("shop_id", input.shopId)
    .eq("campaign_id", input.campaignId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (existing) {
    return {
      id: String(existing.id),
      shop_id: String(existing.shop_id),
      campaign_id: String(existing.campaign_id),
      name: String(existing.name),
      document: asDocument(existing.document, String(existing.id), String(existing.name)),
      traffic_weight: Number(existing.traffic_weight || 100),
      status: String(existing.status || "active"),
    };
  }
  const id = crypto.randomUUID();
  let document = starterPopupDocument(id, input.name);
  const { data: campaign } = await supabase
    .from("campaigns")
    .select("config")
    .eq("id", input.campaignId)
    .eq("shop_id", input.shopId)
    .maybeSingle();
  const skeletonId =
    campaign?.config && typeof campaign.config === "object"
      ? String((campaign.config as { skeletonId?: string }).skeletonId || "")
      : "";
  const skinId =
    campaign?.config && typeof campaign.config === "object"
      ? String((campaign.config as { skinId?: string }).skinId || "")
      : "";
  if (isSkeletonId(skeletonId) && isSkinId(skinId)) {
    document = skinnedDocument(skeletonId, skinId, id, input.name);
  } else if (isSkeletonId(skeletonId)) {
    document = skeletonDocument(skeletonId, id, input.name);
  }
  const { data: shopRow } = await supabase.from("shops").select("settings").eq("id", input.shopId).maybeSingle();
  document = applyDefaultLogo(document, parseShopExtraSettings(shopRow?.settings).defaultLogoUrl);
  const { data, error: insertError } = await supabase
    .from("variants")
    .insert({
      id,
      shop_id: input.shopId,
      campaign_id: input.campaignId,
      name: input.name,
      document,
      primary_game_id: primaryGameIdFromDocument(document),
      funnel_steps: funnelStepsFromDocument(document),
      answer_questions: questionsFromDocument(document),
      traffic_weight: 100,
      status: "active",
      is_control: true,
    })
    .select("id, shop_id, campaign_id, name, document, traffic_weight, status")
    .single();
  if (insertError) throw new Error(insertError.message);
  return {
    id: String(data.id),
    shop_id: String(data.shop_id),
    campaign_id: String(data.campaign_id),
    name: String(data.name),
    document: asDocument(data.document, String(data.id), String(data.name)),
    traffic_weight: Number(data.traffic_weight || 100),
    status: String(data.status || "active"),
  };
}

export async function saveVariantRevision(input: {
  shopId: string;
  variantId: string;
  document: PopupDocument;
  createdBy: string;
  label?: string;
}): Promise<{ createdAt: string }> {
  const checked = validatePopupDocument(input.document);
  if (!checked.ok) throw new Error(checked.errors.join("; "));
  const { data, error } = await supabase
    .from("variant_revisions")
    .insert({
      shop_id: input.shopId,
      variant_id: input.variantId,
      document: checked.document,
      label: input.label ?? null,
      created_by: input.createdBy,
    })
    .select("created_at")
    .single();
  if (error) throw new Error(error.message);
  return { createdAt: String(data.created_at) };
}

export async function latestRevisionDocument(variantId: string): Promise<PopupDocument | null> {
  const { data, error } = await supabase
    .from("variant_revisions")
    .select("document")
    .eq("variant_id", variantId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const checked = validatePopupDocument(data.document);
  return checked.ok ? checked.document : null;
}

export async function editorDocumentForVariant(
  live: PopupDocument,
  variantId: string,
): Promise<PopupDocument> {
  return editorWorkingDocument(live, await latestRevisionDocument(variantId));
}

export async function saveVariantDocument(input: {
  shopId: string;
  variantId: string;
  document: PopupDocument;
  createdBy: string;
  label?: string;
}): Promise<void> {
  const checked = validatePopupDocument(input.document);
  if (!checked.ok) throw new Error(checked.errors.join("; "));
  await saveVariantRevision({
    shopId: input.shopId,
    variantId: input.variantId,
    document: checked.document,
    createdBy: input.createdBy,
    label: input.label,
  });
  const { error } = await supabase
    .from("variants")
    .update({
      document: checked.document,
      name: checked.document.name,
      primary_game_id: primaryGameIdFromDocument(checked.document),
      funnel_steps: funnelStepsFromDocument(checked.document),
      answer_questions: questionsFromDocument(checked.document),
    })
    .eq("id", input.variantId)
    .eq("shop_id", input.shopId);
  if (error) throw new Error(error.message);
  bustCampaignsCache(input.shopId);
}

export async function publishVariantDocument(input: {
  shopId: string;
  variantId: string;
  document: PopupDocument;
  createdBy: string;
}): Promise<{ createdAt: string }> {
  const checked = validatePopupDocument(input.document);
  if (!checked.ok) throw new Error(checked.errors.join("; "));
  const saved = await saveVariantRevision({
    ...input,
    document: checked.document,
    label: "Publish",
  });
  const { error } = await supabase
    .from("variants")
    .update({
      document: checked.document,
      name: checked.document.name,
      primary_game_id: primaryGameIdFromDocument(checked.document),
      funnel_steps: funnelStepsFromDocument(checked.document),
      answer_questions: questionsFromDocument(checked.document),
    })
    .eq("id", input.variantId)
    .eq("shop_id", input.shopId);
  if (error) throw new Error(error.message);
  bustCampaignsCache(input.shopId);
  return saved;
}

export type RevisionRow = {
  id: string;
  created_at: string;
  label: string | null;
};

export async function listTrafficVariants(
  shopId: string,
  campaignId: string,
): Promise<Array<{ id: string; weight: number; document: PopupDocument }>> {
  const { data, error } = await supabase
    .from("variants")
    .select("id, name, traffic_weight, document")
    .eq("shop_id", shopId)
    .eq("campaign_id", campaignId)
    .eq("status", "active")
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    weight: Number(row.traffic_weight || 100),
    document: asDocument(row.document, String(row.id), String(row.name || row.id)),
  }));
}

export async function firstVariantForCampaign(
  shopId: string,
  campaignId: string,
): Promise<VariantRow | null> {
  const { data, error } = await supabase
    .from("variants")
    .select("id, shop_id, campaign_id, name, document, traffic_weight, status")
    .eq("shop_id", shopId)
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    id: String(data.id),
    shop_id: String(data.shop_id),
    campaign_id: String(data.campaign_id),
    name: String(data.name),
    document: asDocument(data.document, String(data.id), String(data.name)),
    traffic_weight: Number(data.traffic_weight || 100),
    status: String(data.status || "active"),
  };
}

export async function listVariantRevisions(variantId: string): Promise<RevisionRow[]> {
  const { data, error } = await supabase
    .from("variant_revisions")
    .select("id, created_at, label")
    .eq("variant_id", variantId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    created_at: String(row.created_at),
    label: (row.label as string) ?? null,
  }));
}

export async function restoreVariantRevision(input: {
  shopId: string;
  variantId: string;
  revisionId: string;
  createdBy: string;
}): Promise<{ document: PopupDocument; createdAt: string }> {
  const { data, error } = await supabase
    .from("variant_revisions")
    .select("document")
    .eq("id", input.revisionId)
    .eq("variant_id", input.variantId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Revision not found");
  const checked = validatePopupDocument(data.document);
  if (!checked.ok) throw new Error(checked.errors.join("; "));
  const saved = await saveVariantRevision({
    shopId: input.shopId,
    variantId: input.variantId,
    document: checked.document,
    createdBy: input.createdBy,
    label: "Restore",
  });
  return { document: checked.document, createdAt: saved.createdAt };
}

export async function latestRevisionAt(variantId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("variant_revisions")
    .select("created_at")
    .eq("variant_id", variantId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? String(data.created_at) : null;
}
