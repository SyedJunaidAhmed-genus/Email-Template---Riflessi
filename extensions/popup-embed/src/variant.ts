/** Sticky variant assignment (SPEC 6.7). */

import { bucket10000 } from "./hash.ts";

export type TrafficVariant = {
  id: string;
  weight: number;
};

export function normalizeVariants(campaignId: string, raw: unknown): TrafficVariant[] {
  const rows = Array.isArray(raw) ? raw : [];
  const parsed: TrafficVariant[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const id = String((row as { id?: unknown }).id || "").trim();
    const weight = Number((row as { weight?: unknown; traffic_weight?: unknown }).weight
      ?? (row as { traffic_weight?: unknown }).traffic_weight);
    if (!id) continue;
    parsed.push({ id, weight: Number.isFinite(weight) && weight > 0 ? weight : 0 });
  }
  if (parsed.length === 0) return [{ id: campaignId, weight: 100 }];
  parsed.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (parsed.every((item) => item.weight <= 0)) {
    return parsed.map((item) => ({ ...item, weight: 1 }));
  }
  return parsed;
}

export function assignVariant(input: {
  vid: string;
  campaignId: string;
  variants?: unknown;
  existing?: string;
}): string {
  const variants = normalizeVariants(input.campaignId, input.variants);
  if (input.existing && variants.some((item) => item.id === input.existing)) {
    return input.existing;
  }
  const total = variants.reduce((sum, item) => sum + item.weight, 0) || 1;
  const bucket = bucket10000(`${input.vid}:${input.campaignId}:v`);
  let cumulative = 0;
  for (const variant of variants) {
    cumulative += variant.weight;
    if (bucket < (cumulative / total) * 10000) return variant.id;
  }
  return variants[variants.length - 1].id;
}
