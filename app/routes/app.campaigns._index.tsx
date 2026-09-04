import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { listCampaigns, listTemplates, createCampaign } from "../lib/campaigns.server";
import { galleryItems } from "../lib/gallery";
import { loadCampaignFacts } from "../lib/analytics.server";
import { resolveRange } from "../lib/dates";
import { formatNumber, formatPercent, conversionRate } from "../lib/format";
import { AppEmbedSetupBanner, MerchantPausedBanner, StatusBadge } from "../components/ui";
import { embeddedRedirect } from "../lib/embedded-app.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const range = resolveRange("last_30", shop.iana_timezone);
  const [campaigns, templates, facts] = await Promise.all([
    listCampaigns(shop.id),
    listTemplates(),
    loadCampaignFacts(shop.id, range.start, range.end),
  ]);
  return { shop, campaigns, templates, facts };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await requireShop(request);
  const form = await request.formData();
  const templateId = String(form.get("templateId") || "");
  const templateName = String(form.get("templateName") || "New campaign");
  const campaign = await createCampaign({
    shopId: shop.id,
    templateId: templateId || null,
    name: templateName,
  });
  throw embeddedRedirect(request, `/app/campaigns/${campaign.id}`);
};

export default function CampaignsIndex() {
  const { shop, campaigns, templates, facts } = useLoaderData<typeof loader>();
  const gallery = galleryItems();

  return (
    <s-page heading="Campaigns">
      <s-stack direction="block" gap="large">
        <AppEmbedSetupBanner />
        <MerchantPausedBanner
          paused={shop.popups_paused_by_merchant}
          pausedAt={shop.popups_paused_at}
          timeZone={shop.iana_timezone}
        />
        <s-section heading="Start from a template">
          <s-paragraph color="subdued">
            Thirty templates: six flows and five looks. Phone always comes after email.
          </s-paragraph>
          <s-grid gridTemplateColumns="repeat(2, 1fr)" gap="base">
            {gallery.map((item) => (
              <s-box
                key={item.id}
                padding="base"
                border="base"
                borderRadius="base"
              >
                <s-stack direction="block" gap="small">
                  {item.badge ? <s-text>{item.badge}</s-text> : null}
                  <img
                    src={item.skin.thumbnail}
                    alt=""
                    width={320}
                    height={200}
                    style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8 }}
                  />
                  <s-heading>
                    {item.skeleton.name} · {item.skin.name}
                  </s-heading>
                  <s-text color="subdued">{item.skeleton.description}</s-text>
                  <Form method="post">
                    <input type="hidden" name="templateId" value={item.id} />
                    <input
                      type="hidden"
                      name="templateName"
                      value={`${item.skeleton.name} · ${item.skin.name}`}
                    />
                    <s-button type="submit" variant={item.preselected ? "primary" : "secondary"}>
                      Use template
                    </s-button>
                  </Form>
                </s-stack>
              </s-box>
            ))}
            {templates.map((template) => (
              <s-box
                key={template.id}
                padding="base"
                border="base"
                borderRadius="base"
              >
                <s-stack direction="block" gap="small">
                  <s-heading>{template.name}</s-heading>
                  <s-text color="subdued">{template.description}</s-text>
                  <Form method="post">
                    <input type="hidden" name="templateId" value={template.id} />
                    <input type="hidden" name="templateName" value={template.name} />
                    <s-button type="submit" variant="primary">
                      Use template
                    </s-button>
                  </Form>
                </s-stack>
              </s-box>
            ))}
          </s-grid>
        </s-section>

        <s-section heading="Your campaigns">
          {campaigns.length === 0 ? (
            <s-paragraph>No campaigns yet. Pick a template above.</s-paragraph>
          ) : (
            <s-table>
              <s-table-header-row>
                <s-table-header>Name</s-table-header>
                <s-table-header>Status</s-table-header>
                <s-table-header>Views</s-table-header>
                <s-table-header>Emails</s-table-header>
                <s-table-header>Rate</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {campaigns.map((campaign) => {
                  const stats = facts[campaign.id] ?? {
                    impressions: 0,
                    submits: 0,
                    emails_captured: 0,
                    sms_captured: 0,
                  };
                  return (
                    <s-table-row key={campaign.id}>
                      <s-table-cell>
                        <s-link href={`/app/campaigns/${campaign.id}`}>
                          {campaign.name}
                        </s-link>
                      </s-table-cell>
                      <s-table-cell>
                        <StatusBadge status={campaign.status} />
                      </s-table-cell>
                      <s-table-cell>{formatNumber(stats.impressions)}</s-table-cell>
                      <s-table-cell>{formatNumber(stats.emails_captured)}</s-table-cell>
                      <s-table-cell>
                        {formatPercent(conversionRate(stats.submits, stats.impressions))}
                      </s-table-cell>
                    </s-table-row>
                  );
                })}
              </s-table-body>
            </s-table>
          )}
        </s-section>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
