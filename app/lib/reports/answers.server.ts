import type { LoaderFunctionArgs } from "react-router";
import { requireShop } from "../require-shop.server";
import { resolveRange } from "../dates";
import { listCampaigns } from "../campaigns.server";
import { loadAnswerFacts, loadVariantQuestions } from "../analytics.server";
import {
  answersCsv,
  answerPerformanceCsv,
  buildAnswerPerformance,
  buildAnswerShares,
  mergeAnswerQuestions,
  type AnswerFactCounts,
} from "../answers";
import {
  hasDimensionFilters,
  parseReportFilters,
  sliceQuery,
  variantsMatchingFilters,
} from "../report-filters";
import { finishCsvExport } from "../report-export.server";

async function loadAnswerRows(request: Request) {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const filters = parseReportFilters(url.searchParams);
  const [campaigns, variants] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantQuestions(shop.id),
  ]);
  const matching = variantsMatchingFilters(variants, filters);
  const facts = await loadAnswerFacts({
    shopId: shop.id,
    start: range.start,
    end: range.end,
    sliced: hasDimensionFilters(filters),
    ...sliceQuery(filters),
    variantIds: filters.campaignId || filters.gameId || filters.variantId ? matching.map((row) => row.id) : undefined,
  });
  const questions = mergeAnswerQuestions(matching.map((row) => row.answerQuestions));
  const factRows: AnswerFactCounts[] = facts.map((row) => ({
    questionKey: row.questionKey,
    answerKey: row.answerKey,
    count: row.count,
    submits: row.submits,
    attributedRevenue: row.attributedRevenue,
  }));
  return {
    shop,
    url,
    range,
    filters,
    campaigns,
    variants,
    questions,
    factRows,
  };
}

export async function loadAnswersReport({ request }: LoaderFunctionArgs) {
  const loaded = await loadAnswerRows(request);
  const rows = buildAnswerShares(loaded.questions, loaded.factRows);
  if (loaded.url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: loaded.shop.id,
      shopDomain: loaded.shop.shop_domain,
      filename: `answers-${loaded.range.start}-${loaded.range.end}.csv`,
      kind: "answers",
      rowCount: rows.length,
      csv: answersCsv(rows),
    });
    if (exported) return exported;
  }
  return {
    range: loaded.range,
    filters: loaded.filters,
    campaigns: loaded.campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: loaded.variants.map((v) => ({ id: v.id, campaignId: v.campaignId, name: v.name })),
    games: [...new Set(loaded.variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    queued: loaded.url.searchParams.get("queued") === "1",
    rows,
  };
}

export async function loadAnswerPerformanceReport({ request }: LoaderFunctionArgs) {
  const loaded = await loadAnswerRows(request);
  const rows = buildAnswerPerformance(loaded.questions, loaded.factRows);
  if (loaded.url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: loaded.shop.id,
      shopDomain: loaded.shop.shop_domain,
      filename: `answer-performance-${loaded.range.start}-${loaded.range.end}.csv`,
      kind: "answer-performance",
      rowCount: rows.length,
      csv: answerPerformanceCsv(rows),
    });
    if (exported) return exported;
  }
  return {
    range: loaded.range,
    filters: loaded.filters,
    currency: loaded.shop.currency_code || "USD",
    campaigns: loaded.campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: loaded.variants.map((v) => ({ id: v.id, campaignId: v.campaignId, name: v.name })),
    games: [...new Set(loaded.variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    queued: loaded.url.searchParams.get("queued") === "1",
    rows,
  };
}
