import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { listSubscribers } from "../lib/subscribers.server";
import { listCampaigns } from "../lib/campaigns.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const query = url.searchParams.get("q");
  const campaignId = url.searchParams.get("campaignId");
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const limit = 50;
  const [{ rows, total }, campaigns] = await Promise.all([
    listSubscribers({
      shopId: shop.id,
      query,
      campaignId: campaignId || null,
      limit,
      offset: (page - 1) * limit,
    }),
    listCampaigns(shop.id),
  ]);
  return { rows, total, page, query: query ?? "", campaignId: campaignId ?? "", campaigns };
};

export default function SubscribersPage() {
  const { rows, total, page, query, campaignId, campaigns } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Subscribers">
      <s-stack direction="block" gap="base">
        <s-paragraph color="subdued">
          {total} captured. New emails sync to Klaviyo when an integration is connected.
        </s-paragraph>
        <Form method="get">
          <s-stack direction="inline" gap="base" alignItems="end">
            <s-text-field name="q" label="Search email or phone" value={query} />
            <s-select name="campaignId" label="Campaign" value={campaignId}>
              <s-option value="">All campaigns</s-option>
              {campaigns.map((campaign) => (
                <s-option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </s-option>
              ))}
            </s-select>
            <s-button type="submit">Filter</s-button>
          </s-stack>
        </Form>

        {rows.length === 0 ? (
          <s-paragraph>No subscribers yet.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Email</s-table-header>
              <s-table-header>Phone</s-table-header>
              <s-table-header>Klaviyo</s-table-header>
                  <s-table-header>Consent</s-table-header>
                  <s-table-header>Captured</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {rows.map((row) => (
                <s-table-row key={row.id}>
                  <s-table-cell>{row.email || "—"}</s-table-cell>
                  <s-table-cell>{row.phone || "—"}</s-table-cell>
                  <s-table-cell>{row.klaviyo_status}</s-table-cell>
                  <s-table-cell>
                    <details>
                      <summary>
                        {row.sms_consent ? "SMS" : ""}
                        {row.sms_consent && row.email_consent ? " · " : ""}
                        {row.email_consent ? "Email" : row.sms_consent ? "" : "—"}
                      </summary>
                      <pre>{JSON.stringify(row.consent_snapshot ?? {}, null, 2)}</pre>
                    </details>
                  </s-table-cell>
                  <s-table-cell>
                    {new Date(row.created_at).toLocaleString()}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
        <s-text color="subdued">Page {page}</s-text>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
