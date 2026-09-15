import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadAnswerFacts, loadVariantQuestions } from "../lib/analytics.server";
import { ReportFilterBar } from "../components/report-filters";
import { ReportChrome } from "../components/report-chrome";
import { formatNumber, formatPercent } from "../lib/format";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { legacyReportPath, reportQuery } from "../lib/report-types";
import {
  answersCsv,
  buildAnswerShares,
  mergeAnswerQuestions,
  type AnswerFactCounts,
} from "../lib/answers";
import {
  hasDimensionFilters,
  parseReportFilters,
  sliceQuery,
  variantsMatchingFilters,
} from "../lib/report-filters";
import { finishCsvExport } from "../lib/report-export.server";

export async function loadAnswersReport({ request }: LoaderFunctionArgs) {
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
  const rows = buildAnswerShares(questions, factRows);
  if (url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: `answers-${range.start}-${range.end}.csv`,
      kind: "answers",
      rowCount: rows.length,
      csv: answersCsv(rows),
    });
    if (exported) return exported;
  }
  return {
    range,
    filters,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, campaignId: v.campaignId, name: v.name })),
    games: [...new Set(variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    queued: url.searchParams.get("queued") === "1",
    rows,
  };
}

export type AnswersReportData = Exclude<Awaited<ReturnType<typeof loadAnswersReport>>, Response>;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  embeddedRedirect(request, legacyReportPath(request, "answers"));
};

export function AnswersReportView({ data }: { data: AnswersReportData }) {
  const csv = reportQuery({
    type: "answers",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="answers" csvHref={`?${csv}`}>
      <ReportFilterBar
        preset={data.range.preset}
        start={data.range.start}
        end={data.range.end}
        compareStart={data.range.compareStart}
        compareEnd={data.range.compareEnd}
        filters={data.filters}
        campaigns={data.campaigns}
        variants={data.variants}
        games={data.games}
        queued={data.queued}
        hiddenFields={{ type: "answers" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No answers in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Question</s-table-header>
              <s-table-header>Answer</s-table-header>
              <s-table-header>Count</s-table-header>
              <s-table-header>Share</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={`${row.questionKey}:${row.answerKey}`}>
                  <s-table-cell>{row.questionText}</s-table-cell>
                  <s-table-cell>{row.answerLabel}</s-table-cell>
                  <s-table-cell>{formatNumber(row.count)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.share)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}

export default function AnswersReport() {
  return null;
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
