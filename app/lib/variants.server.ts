import supabase from "../db.server";
import { starterPopupDocument } from "./editor-document";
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
  const document = starterPopupDocument(id, input.name);
  const { data, error: insertError } = await supabase
    .from("variants")
    .insert({
      id,
      shop_id: input.shopId,
      campaign_id: input.campaignId,
      name: input.name,
      document,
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

export async function latestDraftDocument(variantId: string): Promise<PopupDocument | null> {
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
      document: input.document,
      label: input.label ?? null,
      created_by: input.createdBy,
    })
    .select("created_at")
    .single();
  if (error) throw new Error(error.message);
  return { createdAt: String(data.created_at) };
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
