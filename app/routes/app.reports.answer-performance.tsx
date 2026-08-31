import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadAnswerFacts, loadVariantQuestions } from "../lib/analytics.server";
import { DateRangeBar } from "../components/ui";
import { ReportNav } from "../components/report-nav";
import { formatNumber, formatPercent } from "../lib/format";
import {
  answerPerformanceCsv,
  buildAnswerPerformance,
  parseAnswerQuestions,
  type AnswerFactCounts,
} from "../lib/answers";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const campaignId = url.searchParams.get("campaign") || "";
  const variantId = url.searchParams.get("variant") || "";
  const [campaigns, variants, facts] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantQuestions(shop.id),
    loadAnswerFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      variantId: variantId || undefined,
    }),
  ]);
  const visible = variants.filter((row) => !campaignId || row.campaignId === campaignId);
  const selectedId = variantId || visible[0]?.id || "";
  const selected = visible.find((row) => row.id === selectedId);
  const questions = parseAnswerQuestions(selected?.answerQuestions);
  const factRows: AnswerFactCounts[] = facts
    .filter((row) => !selectedId || row.variantId === selectedId)
    .map((row) => ({
      questionKey: row.questionKey,
      answerKey: row.answerKey,
      count: row.count,
      submits: row.submits,
      attributedRevenue: row.attributedRevenue,
    }));
  const rows = buildAnswerPerformance(questions, factRows);
  if (url.searchParams.get("export") === "csv") {
    return new Response(answerPerformanceCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="answer-performance-${range.start}-${range.end}.csv"`,
      },
    });
  }
  return {
    range,
    campaignId,
    variantId: selectedId,
    currency: shop.currency_code || "USD",
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: visible.map((v) => ({ id: v.id, campaignId: v.campaignId, name: v.name })),
    rows,
  };
};

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export default function AnswerPerformanceReport() {
  const data = useLoaderData<typeof loader>();
  const hidden: Record<string, string> = {};
  if (data.campaignId) hidden.campaign = data.campaignId;
  if (data.variantId) hidden.variant = data.variantId;
  const csv = new URLSearchParams({ range: data.range.preset, export: "csv" });
  if (data.range.preset === "custom") {
    csv.set("start", data.range.start);
    csv.set("end", data.range.end);
  }
  if (data.campaignId) csv.set("campaign", data.campaignId);
  if (data.variantId) csv.set("variant", data.variantId);

  return (
    <s-page heading="Performance by answer">
      <s-stack direction="block" gap="base">
        <ReportNav current="/app/reports/answer-performance" />
        <s-paragraph>
          Submit rate and revenue per impression grouped by answer.
        </s-paragraph>
        <DateRangeBar
          preset={data.range.preset}
          start={data.range.start}
          end={data.range.end}
          compareStart={data.range.compareStart}
          compareEnd={data.range.compareEnd}
          hiddenFields={hidden}
        />
        <Form method="get">
          <input type="hidden" name="range" value={data.range.preset} />
          {data.range.preset === "custom" ? (
            <>
              <input type="hidden" name="start" value={data.range.start} />
              <input type="hidden" name="end" value={data.range.end} />
            </>
          ) : null}
          <s-stack direction="inline" gap="base" alignItems="end">
            <s-select name="campaign" label="Campaign" value={data.campaignId}>
              <s-option value="">All campaigns</s-option>
              {data.campaigns.map((campaign) => (
                <s-option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </s-option>
              ))}
            </s-select>
            <s-select name="variant" label="Variant" value={data.variantId}>
              {data.variants.map((variant) => (
                <s-option key={variant.id} value={variant.id}>
                  {variant.name || variant.id.slice(0, 8)}
                </s-option>
              ))}
            </s-select>
            <s-button type="submit" variant="primary">
              Apply
            </s-button>
          </s-stack>
        </Form>
        <s-link href={`?${csv.toString()}`}>Export CSV</s-link>
        {data.rows.length === 0 ? (
          <s-paragraph>No answers in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Question</s-table-header>
              <s-table-header>Answer</s-table-header>
              <s-table-header>Count</s-table-header>
              <s-table-header>Submit rate</s-table-header>
              <s-table-header>Revenue per impression</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={`${row.questionKey}:${row.answerKey}`}>
                  <s-table-cell>{row.questionText}</s-table-cell>
                  <s-table-cell>{row.answerLabel}</s-table-cell>
                  <s-table-cell>{formatNumber(row.count)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.submitRate)}</s-table-cell>
                  <s-table-cell>
                    {row.revenuePerImpression == null
                      ? "—"
                      : money(row.revenuePerImpression, data.currency)}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
