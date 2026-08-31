import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { listAbHistory } from "../lib/ab-tests.server";

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function historyCsv(
  rows: Array<{
    name: string;
    campaignName: string;
    startedAt: string;
    endedAt: string | null;
    variantSnapshot: Array<{ name: string }>;
    outcome: string;
    winnerName: string | null;
  }>,
): string {
  const header = "name,campaign,started,ended,variants,outcome,winner";
  const lines = rows.map((row) =>
    [
      csvEscape(row.name),
      csvEscape(row.campaignName),
      csvEscape(row.startedAt.slice(0, 10)),
      csvEscape(row.endedAt ? row.endedAt.slice(0, 10) : ""),
      csvEscape(row.variantSnapshot.map((variant) => variant.name).join(" · ")),
      csvEscape(row.outcome),
      csvEscape(row.winnerName || ""),
    ].join(","),
  );
  return [header, ...lines].join("\n");
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const rows = await listAbHistory(shop.id);
  const url = new URL(request.url);
  if (url.searchParams.get("export") === "csv") {
    return new Response(historyCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ab-tests.csv"',
      },
    });
  }
  return { rows };
};

export default function AbTestsHistory() {
  const { rows } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Tests">
      <s-stack direction="block" gap="base">
        <s-paragraph>
          A permanent log of every test: name, campaign, dates, variants, outcome (ongoing,
          winner, inconclusive, stopped), and winner.
        </s-paragraph>
        <s-link href="?export=csv">Export CSV</s-link>
        {rows.length === 0 ? (
          <s-paragraph>No tests yet. Add a second variant on a campaign to start one.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Name</s-table-header>
              <s-table-header>Campaign</s-table-header>
              <s-table-header>Started</s-table-header>
              <s-table-header>Ended</s-table-header>
              <s-table-header>Variants</s-table-header>
              <s-table-header>Outcome</s-table-header>
              <s-table-header>Winner</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {rows.map((row) => (
                <s-table-row key={row.id}>
                  <s-table-cell>{row.name}</s-table-cell>
                  <s-table-cell>
                    <s-link href={`/app/campaigns/${row.campaignId}`}>{row.campaignName}</s-link>
                  </s-table-cell>
                  <s-table-cell>{row.startedAt.slice(0, 10)}</s-table-cell>
                  <s-table-cell>{row.endedAt ? row.endedAt.slice(0, 10) : "—"}</s-table-cell>
                  <s-table-cell>
                    {row.variantSnapshot.map((variant) => variant.name).join(" · ") || "—"}
                  </s-table-cell>
                  <s-table-cell>{row.outcome}</s-table-cell>
                  <s-table-cell>{row.winnerName || "—"}</s-table-cell>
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
