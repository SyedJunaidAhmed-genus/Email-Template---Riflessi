import supabase from "../db.server";
import { bustCampaignsCache } from "./delivery";
import {
  AB_CACHE_MS,
  AB_DRAWS,
  AB_MIN_SAMPLE,
  displayedOutcome,
  equalTrafficWeights,
  nextVariantLetter,
  probabilityToWin,
  type AbOutcome,
} from "./ab-test";
import { funnelStepsFromDocument } from "./funnel";
import { questionsFromDocument } from "./answers";
import { primaryGameIdFromDocument } from "./primary-game";
import { starterPopupDocument } from "./editor-document";
import type { PopupDocument } from "@email-popup/schema";
import { validatePopupDocument } from "@email-popup/schema";

export type AbTestRow = {
  id: string;
  campaignId: string;
  name: string;
  startedAt: string;
  endedAt: string | null;
  outcome: AbOutcome;
  winnerVariantId: string | null;
  minimumSample: number;
  variantSnapshot: Array<{ id: string; name: string }>;
};

type CachedStats = {
  at: number;
  probabilities: Array<{ id: string; probability: number }>;
  outcome: AbOutcome;
};

const statsCache = new Map<string, CachedStats>();

function asDocument(raw: unknown, id: string, name: string): PopupDocument {
  const checked = validatePopupDocument(raw);
  if (checked.ok) return checked.document;
  return starterPopupDocument(id, name);
}

function parseSnapshot(raw: unknown): Array<{ id: string; name: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const id = String((row as { id?: unknown }).id || "");
      const name = String((row as { name?: unknown }).name || id);
      return id ? { id, name } : null;
    })
    .filter((row): row is { id: string; name: string } => Boolean(row));
}

function parseTest(row: Record<string, unknown>): AbTestRow {
  const outcome = String(row.outcome || "ongoing");
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    name: String(row.name || "Test"),
    startedAt: String(row.started_at),
    endedAt: row.ended_at ? String(row.ended_at) : null,
    outcome:
      outcome === "winner" || outcome === "inconclusive" || outcome === "stopped" || outcome === "ongoing"
        ? outcome
        : "ongoing",
    winnerVariantId: row.winner_variant_id ? String(row.winner_variant_id) : null,
    minimumSample: Number(row.minimum_sample_per_variant || AB_MIN_SAMPLE),
    variantSnapshot: parseSnapshot(row.variant_snapshot),
  };
}

export async function listCampaignVariants(
  shopId: string,
  campaignId: string,
): Promise<
  Array<{
    id: string;
    name: string;
    status: string;
    trafficWeight: number;
    primaryGameId: string | null;
    isControl: boolean;
  }>
> {
  const { data, error } = await supabase
    .from("variants")
    .select("id, name, status, traffic_weight, primary_game_id, is_control")
    .eq("shop_id", shopId)
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name || ""),
    status: String(row.status || "active"),
    trafficWeight: Number(row.traffic_weight || 0),
    primaryGameId: row.primary_game_id ? String(row.primary_game_id) : null,
    isControl: row.is_control === true,
  }));
}

export async function getOngoingAbTest(shopId: string, campaignId: string): Promise<AbTestRow | null> {
  const { data, error } = await supabase
    .from("ab_tests")
    .select("*")
    .eq("shop_id", shopId)
    .eq("campaign_id", campaignId)
    .in("outcome", ["ongoing", "inconclusive"])
    .is("ended_at", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? parseTest(data as Record<string, unknown>) : null;
}

export async function listAbTests(shopId: string): Promise<AbTestRow[]> {
  const { data, error } = await supabase
    .from("ab_tests")
    .select("*")
    .eq("shop_id", shopId)
    .order("started_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => parseTest(row as Record<string, unknown>));
}

export type AbHistoryRow = AbTestRow & {
  campaignName: string;
  winnerName: string | null;
};

export async function listAbHistory(shopId: string): Promise<AbHistoryRow[]> {
  const tests = await listAbTests(shopId);
  const campaignIds = [...new Set(tests.map((row) => row.campaignId))];
  const names = new Map<string, string>();
  if (campaignIds.length) {
    const { data, error } = await supabase
      .from("campaigns")
      .select("id, name")
      .eq("shop_id", shopId)
      .in("id", campaignIds);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      names.set(String(row.id), String(row.name || "Campaign"));
    }
  }
  return tests.map((test) => ({
    ...test,
    campaignName: names.get(test.campaignId) || "Campaign",
    winnerName:
      test.variantSnapshot.find((row) => row.id === test.winnerVariantId)?.name ?? null,
  }));
}

export async function loadVariantSubmitFacts(
  shopId: string,
  campaignId: string,
  startDate: string,
): Promise<Record<string, { impressions: number; submits: number }>> {
  const { data, error } = await supabase
    .from("daily_variant_facts")
    .select("variant_id, impressions, submits")
    .eq("shop_id", shopId)
    .eq("campaign_id", campaignId)
    .eq("device", "all")
    .gte("report_date", startDate);
  if (error) throw new Error(error.message);
  const totals: Record<string, { impressions: number; submits: number }> = {};
  for (const row of data ?? []) {
    const id = String(row.variant_id);
    const current = totals[id] ?? { impressions: 0, submits: 0 };
    current.impressions += Number(row.impressions || 0);
    current.submits += Number(row.submits || 0);
    totals[id] = current;
  }
  return totals;
}

async function snapshotActiveVariants(shopId: string, campaignId: string) {
  const variants = (await listCampaignVariants(shopId, campaignId)).filter((row) => row.status === "active");
  return variants.map((row) => ({ id: row.id, name: row.name }));
}

async function equalizeActiveWeights(shopId: string, campaignId: string): Promise<void> {
  const active = (await listCampaignVariants(shopId, campaignId)).filter((row) => row.status === "active");
  const weights = equalTrafficWeights(active.length);
  for (let i = 0; i < active.length; i += 1) {
    await supabase
      .from("variants")
      .update({ traffic_weight: weights[i] })
      .eq("id", active[i]!.id)
      .eq("shop_id", shopId);
  }
}

export async function addTestVariant(input: {
  shopId: string;
  campaignId: string;
  campaignName: string;
}): Promise<{ variantId: string; testId: string }> {
  const variants = await listCampaignVariants(input.shopId, input.campaignId);
  const active = variants.filter((row) => row.status === "active");
  const source = active[0] ?? variants[0];
  if (!source) throw new Error("Create the campaign editor document first.");
  const { data: sourceRow, error: sourceError } = await supabase
    .from("variants")
    .select("document")
    .eq("id", source.id)
    .eq("shop_id", input.shopId)
    .maybeSingle();
  if (sourceError) throw new Error(sourceError.message);
  const document = asDocument(sourceRow?.document, source.id, source.name);
  const letter = nextVariantLetter(active.map((row) => row.name));
  const id = crypto.randomUUID();
  const { error: insertError } = await supabase.from("variants").insert({
    id,
    shop_id: input.shopId,
    campaign_id: input.campaignId,
    name: `Variant ${letter}`,
    document,
    primary_game_id: primaryGameIdFromDocument(document),
    funnel_steps: funnelStepsFromDocument(document),
    answer_questions: questionsFromDocument(document),
    traffic_weight: 0,
    status: "active",
    is_control: false,
  });
  if (insertError) throw new Error(insertError.message);

  await equalizeActiveWeights(input.shopId, input.campaignId);
  const snapshot = await snapshotActiveVariants(input.shopId, input.campaignId);
  let test = await getOngoingAbTest(input.shopId, input.campaignId);
  if (!test) {
    const { data, error } = await supabase
      .from("ab_tests")
      .insert({
        shop_id: input.shopId,
        campaign_id: input.campaignId,
        name: `${input.campaignName} test`,
        metric: "submit_rate",
        outcome: "ongoing",
        variant_snapshot: snapshot,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    test = parseTest(data as Record<string, unknown>);
  } else {
    await supabase
      .from("ab_tests")
      .update({ variant_snapshot: snapshot })
      .eq("id", test.id)
      .eq("shop_id", input.shopId);
  }
  bustCampaignsCache(input.shopId);
  return { variantId: id, testId: test.id };
}

export async function pickAbWinner(input: {
  shopId: string;
  campaignId: string;
  variantId: string;
}): Promise<void> {
  const test = await getOngoingAbTest(input.shopId, input.campaignId);
  const variants = (await listCampaignVariants(input.shopId, input.campaignId)).filter(
    (row) => row.status === "active",
  );
  for (const variant of variants) {
    const winner = variant.id === input.variantId;
    await supabase
      .from("variants")
      .update({
        traffic_weight: winner ? 100 : 0,
        status: winner ? "active" : "archived",
      })
      .eq("id", variant.id)
      .eq("shop_id", input.shopId);
  }
  if (test) {
    await supabase
      .from("ab_tests")
      .update({
        outcome: "winner",
        ended_at: new Date().toISOString(),
        winner_variant_id: input.variantId,
        variant_snapshot: variants.map((row) => ({ id: row.id, name: row.name })),
      })
      .eq("id", test.id)
      .eq("shop_id", input.shopId);
  }
  bustCampaignsCache(input.shopId);
}

export async function stopAbTest(input: { shopId: string; campaignId: string }): Promise<void> {
  const test = await getOngoingAbTest(input.shopId, input.campaignId);
  if (!test) return;
  const variants = (await listCampaignVariants(input.shopId, input.campaignId)).filter(
    (row) => row.status === "active",
  );
  const control = variants.find((row) => row.isControl) ?? variants[0];
  if (control) {
    for (const variant of variants) {
      const keep = variant.id === control.id;
      await supabase
        .from("variants")
        .update({
          traffic_weight: keep ? 100 : 0,
          status: keep ? "active" : "archived",
        })
        .eq("id", variant.id)
        .eq("shop_id", input.shopId);
    }
  }
  await supabase
    .from("ab_tests")
    .update({
      outcome: "stopped",
      ended_at: new Date().toISOString(),
      winner_variant_id: control?.id ?? null,
      variant_snapshot: variants.map((row) => ({ id: row.id, name: row.name })),
    })
    .eq("id", test.id)
    .eq("shop_id", input.shopId);
  bustCampaignsCache(input.shopId);
}

export function testStats(input: {
  test: AbTestRow;
  arms: Array<{ id: string; impressions: number; submits: number }>;
  now?: Date;
  draws?: number;
  rng?: () => number;
}): { probabilities: Array<{ id: string; probability: number }>; outcome: AbOutcome } {
  const key = `${input.test.id}:${input.arms.map((a) => `${a.id}:${a.impressions}:${a.submits}`).join(",")}`;
  const cached = statsCache.get(key);
  if (cached && Date.now() - cached.at < AB_CACHE_MS && !input.rng) {
    return { probabilities: cached.probabilities, outcome: cached.outcome };
  }
  const probabilities = probabilityToWin(input.arms, input.draws ?? AB_DRAWS, input.rng ?? Math.random);
  const outcome = displayedOutcome({
    stored: input.test.outcome,
    startedAt: input.test.startedAt,
    now: input.now,
    minSample: input.test.minimumSample,
    arms: input.arms,
    probabilities,
  });
  statsCache.set(key, { at: Date.now(), probabilities, outcome });
  return { probabilities, outcome };
}
