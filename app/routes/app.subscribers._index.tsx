import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { listSubscriberFilterOptions, listSubscribers } from "../lib/subscribers.server";
import { listCampaigns } from "../lib/campaigns.server";
import { clipExport } from "../lib/attribution-report";
import { finishCsvExport } from "../lib/report-export.server";
import { editorGame } from "@email-popup/games";
import { parseChoiceFilter } from "../lib/report-filters";
import { subscribersListCsv } from "../lib/subscribers";
import { useAppDataLoading } from "../lib/app-nav";
import { SkeletonTable } from "../components/skeleton";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const query = url.searchParams.get("q") || "";
  const campaignId = parseChoiceFilter(url.searchParams.get("campaignId"));
  const variantId = parseChoiceFilter(url.searchParams.get("variantId"));
  const gameId = parseChoiceFilter(url.searchParams.get("gameId"));
  const klaviyo = parseChoiceFilter(url.searchParams.get("klaviyo"));
  const consent = parseChoiceFilter(url.searchParams.get("consent"));
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const exportCsv = url.searchParams.get("export") === "csv";
  const limit = exportCsv ? 5000 : 50;
  const [{ rows, total }, campaigns, filters] = await Promise.all([
    listSubscribers({
      shopId: shop.id,
      query: query || null,
      campaignId: campaignId || null,
      variantId: variantId || null,
      gameId: gameId || null,
      klaviyo: klaviyo || null,
      consent: consent || null,
      limit,
      offset: exportCsv ? 0 : (page - 1) * 50,
    }),
    listCampaigns(shop.id),
    listSubscriberFilterOptions(shop.id),
  ]);
  const clipped = clipExport(rows);
  if (exportCsv) {
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: "subscribers.csv",
      kind: "subscribers",
      rowCount: total,
      csv: subscribersListCsv(clipped.rows),
    });
    if (exported) return exported;
  }
  return {
    rows: clipped.rows,
    truncated: clipped.truncated,
    total,
    page,
    query,
    campaignId,
    variantId,
    gameId,
    klaviyo,
    consent,
    campaigns,
    variants: filters.variants,
    games: filters.games,
    queued: url.searchParams.get("queued") === "1",
    currency: shop.currency_code || "USD",
  };
};

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export default function SubscribersPage() {
  const data = useLoaderData<typeof loader>();
  const loadingResults = useAppDataLoading();
  const csv = new URLSearchParams({
    q: data.query,
    campaignId: data.campaignId,
    variantId: data.variantId,
    gameId: data.gameId,
    klaviyo: data.klaviyo,
    consent: data.consent,
    export: "csv",
  });

  return (
    <s-page heading="Subscribers">
      <s-button slot="primary-action" variant="primary" href={`?${csv.toString()}`}>
        Export CSV
      </s-button>
      <s-stack direction="block" gap="large">
        <s-paragraph color="subdued">
          {data.total} captured. Open a row’s consent snapshot when a complaint arrives.
        </s-paragraph>
        {data.queued ? (
          <s-banner tone="info" heading="Export started">
            This export is over 5,000 rows. A download link will be emailed to the shop email on file.
          </s-banner>
        ) : null}
        <Form method="get">
          <s-section heading="Filters">
            <s-stack direction="block" gap="base">
              <s-grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap="base">
                <s-text-field name="q" label="Search email or phone" value={data.query} />
                <s-select name="campaignId" label="Campaign" value={data.campaignId || "all"}>
                  <s-option value="all">All campaigns</s-option>
                  {data.campaigns.map((campaign) => (
                    <s-option key={campaign.id} value={campaign.id}>
                      {campaign.name}
                    </s-option>
                  ))}
                </s-select>
                <s-select name="variantId" label="Variant" value={data.variantId || "all"}>
                  <s-option value="all">All variants</s-option>
                  {data.variants.map((variant) => (
                    <s-option key={variant.id} value={variant.id}>
                      {variant.name}
                    </s-option>
                  ))}
                </s-select>
                <s-select name="gameId" label="Game" value={data.gameId || "all"}>
                  <s-option value="all">All games</s-option>
                  {data.games.map((id) => (
                    <s-option key={id} value={id}>
                      {editorGame(id)?.meta.name ?? id}
                    </s-option>
                  ))}
                </s-select>
                <s-select name="klaviyo" label="Klaviyo" value={data.klaviyo || "all"}>
                  <s-option value="all">All Klaviyo statuses</s-option>
                  <s-option value="pending">pending</s-option>
                  <s-option value="synced">synced</s-option>
                  <s-option value="error">error</s-option>
                  <s-option value="skipped">skipped</s-option>
                </s-select>
                <s-select name="consent" label="Consent" value={data.consent || "all"}>
                  <s-option value="all">All consent</s-option>
                  <s-option value="email">Email</s-option>
                  <s-option value="sms">SMS</s-option>
                </s-select>
              </s-grid>
              <s-stack direction="inline" gap="base" justifyContent="end">
                <s-button type="submit" variant="primary">
                  Filter
                </s-button>
              </s-stack>
            </s-stack>
          </s-section>
        </Form>
        {data.truncated ? (
          <s-banner tone="warning">Showing the first {data.rows.length} rows.</s-banner>
        ) : null}

        <s-section heading="Results">
          {loadingResults ? (
            <SkeletonTable
              label="Loading subscribers"
              headers={[
                "Email",
                "Phone",
                "Campaign",
                "Variant",
                "Game",
                "Answers",
                "Consent",
                "Klaviyo",
                "Code",
                "Attributed revenue",
                "Snapshot",
              ]}
            />
          ) : data.rows.length === 0 ? (
            <s-paragraph>No subscribers yet.</s-paragraph>
          ) : (
            <s-table>
              <s-table-header-row>
                <s-table-header>Email</s-table-header>
                <s-table-header>Phone</s-table-header>
                <s-table-header>Campaign</s-table-header>
                <s-table-header>Variant</s-table-header>
                <s-table-header>Game</s-table-header>
                <s-table-header>Answers</s-table-header>
                <s-table-header>Consent</s-table-header>
                <s-table-header>Klaviyo</s-table-header>
                <s-table-header>Code</s-table-header>
                <s-table-header>Attributed revenue</s-table-header>
                <s-table-header>Snapshot</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {data.rows.map((row) => (
                  <s-table-row key={row.id}>
                    <s-table-cell>{row.email || "—"}</s-table-cell>
                    <s-table-cell>{row.phone || "—"}</s-table-cell>
                    <s-table-cell>{row.campaignName}</s-table-cell>
                    <s-table-cell>{row.variantName}</s-table-cell>
                    <s-table-cell>{row.gameName}</s-table-cell>
                    <s-table-cell>{row.answersLabel}</s-table-cell>
                    <s-table-cell>{row.consentLabel}</s-table-cell>
                    <s-table-cell>{row.klaviyoStatus}</s-table-cell>
                    <s-table-cell>{row.codeIssued}</s-table-cell>
                    <s-table-cell>{money(row.attributedRevenue, data.currency)}</s-table-cell>
                    <s-table-cell>
                      <details>
                        <summary>consent_snapshot</summary>
                        <pre>{JSON.stringify(row.consentSnapshot ?? {}, null, 2)}</pre>
                      </details>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          )}
          <s-paragraph color="subdued">Page {data.page}</s-paragraph>
        </s-section>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
