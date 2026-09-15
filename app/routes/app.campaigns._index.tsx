import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigate,
  useNavigation,
  useSearchParams,
  useSubmit,
} from "react-router";
import { useEffect, useState } from "react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { documentCollectsPhone } from "@email-popup/schema";
import { requireShop } from "../lib/require-shop.server";
import {
  CAMPAIGN_LIST_PAGE_SIZE,
  createCampaign,
  deleteCampaign,
  getCampaign,
  listCampaignsPage,
  listTemplates,
  parseCampaignListPage,
  updateCampaign,
} from "../lib/campaigns.server";
import { galleryItems } from "../lib/gallery";
import { getOrCreateDefaultVariant } from "../lib/variants.server";
import { loadCampaignFacts } from "../lib/analytics.server";
import { resolveRange } from "../lib/dates";
import { formatNumber, formatPercent, conversionRate } from "../lib/format";
import { AppEmbedSetupBanner, MerchantPausedBanner, StatusBadge } from "../components/ui";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { parseLegalSettings, smsPublishBlocked } from "../lib/compliance";

type ConfirmIntent = "publish" | "pause" | "delete";

type PendingConfirm = {
  intent: ConfirmIntent;
  campaignId: string;
  campaignName: string;
};

type OverlayModal = HTMLElement & {
  showOverlay?: () => void;
  hideOverlay?: () => void;
};

function confirmCopy(pending: PendingConfirm | null): { heading: string; body: string } {
  if (!pending) return { heading: "Confirm", body: "" };
  const name = pending.campaignName;
  if (pending.intent === "delete") {
    return {
      heading: "Delete campaign?",
      body: `Delete ${name}? This cannot be undone.`,
    };
  }
  if (pending.intent === "pause") {
    return {
      heading: "Pause campaign?",
      body: `Pause ${name}? It will stop showing on your storefront.`,
    };
  }
  return {
    heading: "Publish campaign?",
    body: `Publish ${name}? It will start showing on your storefront.`,
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const creating = url.searchParams.get("create") === "1";
  const page = parseCampaignListPage(url.searchParams.get("page"));
  const range = resolveRange("last_30", shop.iana_timezone);
  const [{ rows: campaigns, total }, facts, templates] = await Promise.all([
    creating
      ? Promise.resolve({ rows: [], total: 0, page: 1 })
      : listCampaignsPage(shop.id, { page, limit: CAMPAIGN_LIST_PAGE_SIZE }),
    creating
      ? Promise.resolve({} as Awaited<ReturnType<typeof loadCampaignFacts>>)
      : loadCampaignFacts(shop.id, range.start, range.end),
    creating ? listTemplates() : Promise.resolve([]),
  ]);
  return {
    shop,
    creating,
    templates,
    campaigns,
    facts,
    page,
    total,
    hasPreviousPage: page > 1,
    hasNextPage: page * CAMPAIGN_LIST_PAGE_SIZE < total,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await requireShop(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  const campaignId = String(form.get("campaignId") || "");
  const page = parseCampaignListPage(form.get("page"));
  const listPath = page > 1 ? `/app/campaigns?page=${page}` : "/app/campaigns";

  if (intent === "create") {
    const campaign = await createCampaign({
      shopId: shop.id,
      templateId: String(form.get("templateId") || "") || null,
      name: String(form.get("templateName") || "New campaign"),
    });
    throw embeddedRedirect(request, `/app/campaigns/${campaign.id}`);
  }

  if (intent !== "publish" && intent !== "pause" && intent !== "delete") {
    throw embeddedRedirect(request, listPath);
  }

  const campaign = await getCampaign(shop.id, campaignId);
  if (!campaign) throw embeddedRedirect(request, listPath);

  if (intent === "delete") {
    await deleteCampaign(shop.id, campaign.id);
    throw embeddedRedirect(request, listPath);
  }

  if (intent === "publish") {
    const variant = await getOrCreateDefaultVariant({
      shopId: shop.id,
      campaignId: campaign.id,
      name: campaign.name,
    });
    const smsCapable =
      Boolean(campaign.config.collectSms) || documentCollectsPhone(variant.document);
    if (smsCapable) {
      const blocked = smsPublishBlocked(parseLegalSettings(shop.settings));
      if (blocked) return { error: blocked };
    }
  }

  await updateCampaign(shop.id, campaign.id, {
    status: intent === "publish" ? "published" : "paused",
  });
  throw embeddedRedirect(request, listPath);
};

function pageHref(page: number, current: URLSearchParams): string {
  const params = new URLSearchParams(current);
  params.set("page", String(page));
  return `?${params.toString()}`;
}

export default function CampaignsIndex() {
  const {
    shop,
    creating,
    templates,
    campaigns,
    facts,
    page,
    total,
    hasPreviousPage,
    hasNextPage,
  } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const submit = useSubmit();
  const [searchParams] = useSearchParams();
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const busy = navigation.state !== "idle";
  const copy = confirmCopy(pending);

  useEffect(() => {
    if (!pending) return;
    const modal = document.getElementById("campaign-confirm") as OverlayModal | null;
    modal?.showOverlay?.();
  }, [pending]);

  const closeConfirm = () => {
    const modal = document.getElementById("campaign-confirm") as OverlayModal | null;
    modal?.hideOverlay?.();
    setPending(null);
  };

  const confirmPending = () => {
    if (!pending) return;
    submit(
      { intent: pending.intent, campaignId: pending.campaignId, page: String(page) },
      { method: "post" },
    );
    closeConfirm();
  };

  if (creating) {
    const gallery = galleryItems();
    return (
      <s-page heading="Create campaign">
        <s-link slot="breadcrumb-actions" href="/app/campaigns">
          Campaigns
        </s-link>
        <s-stack direction="block" gap="large">
          <s-section heading="Start from a template">
            <s-paragraph color="subdued">
              Thirty templates: six flows and five looks. Phone always comes after email.
            </s-paragraph>
            <s-grid gridTemplateColumns="repeat(2, 1fr)" gap="base">
              {gallery.map((item) => (
                <s-box key={item.id} padding="base" border="base" borderRadius="base">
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
                      <input type="hidden" name="intent" value="create" />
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
                <s-box key={template.id} padding="base" border="base" borderRadius="base">
                  <s-stack direction="block" gap="small">
                    <s-heading>{template.name}</s-heading>
                    <s-text color="subdued">{template.description}</s-text>
                    <Form method="post">
                      <input type="hidden" name="intent" value="create" />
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
        </s-stack>
      </s-page>
    );
  }

  return (
    <s-page heading="Campaigns">
      <s-button slot="primary-action" variant="primary" href="?create=1">
        Create campaign
      </s-button>
      <s-modal
        id="campaign-confirm"
        heading={copy.heading}
        size="small"
        onHide={() => setPending(null)}
      >
        <s-paragraph>{copy.body}</s-paragraph>
        <s-button slot="secondary-actions" onClick={closeConfirm}>
          Cancel
        </s-button>
        <s-button
          slot="primary-action"
          variant="primary"
          {...(pending?.intent === "delete" ? { tone: "critical" } : {})}
          {...(busy ? { loading: true } : {})}
          onClick={confirmPending}
        >
          Confirm
        </s-button>
      </s-modal>
      <s-stack direction="block" gap="large">
        <AppEmbedSetupBanner />
        <MerchantPausedBanner
          paused={shop.popups_paused_by_merchant}
          pausedAt={shop.popups_paused_at}
          timeZone={shop.iana_timezone}
        />
        {actionData && "error" in actionData && actionData.error ? (
          <s-banner tone="critical">{actionData.error}</s-banner>
        ) : null}
        <s-section heading="Your campaigns">
          {campaigns.length === 0 ? (
            total === 0 ? (
              <s-paragraph>
                No campaigns yet.{" "}
                <s-link href="?create=1">Create a campaign</s-link>
              </s-paragraph>
            ) : (
              <s-paragraph>No campaigns on this page.</s-paragraph>
            )
          ) : (
            <s-table
              paginate
              hasPreviousPage={hasPreviousPage}
              hasNextPage={hasNextPage}
              {...(busy ? { loading: true } : {})}
              onPreviousPage={() => navigate(pageHref(page - 1, searchParams))}
              onNextPage={() => navigate(pageHref(page + 1, searchParams))}
            >
              <s-table-header-row>
                <s-table-header>Name</s-table-header>
                <s-table-header>Status</s-table-header>
                <s-table-header>Views</s-table-header>
                <s-table-header>Emails</s-table-header>
                <s-table-header>Rate</s-table-header>
                <s-table-header>Actions</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {campaigns.map((campaign) => {
                  const stats = facts[campaign.id] ?? {
                    impressions: 0,
                    submits: 0,
                    emails_captured: 0,
                    sms_captured: 0,
                  };
                  const live = campaign.status === "published";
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
                      <s-table-cell>
                        <s-stack direction="inline" gap="small">
                          {live ? (
                            <s-button
                              type="button"
                              onClick={() =>
                                setPending({
                                  intent: "pause",
                                  campaignId: campaign.id,
                                  campaignName: campaign.name,
                                })
                              }
                            >
                              Pause
                            </s-button>
                          ) : (
                            <s-button
                              type="button"
                              variant="primary"
                              onClick={() =>
                                setPending({
                                  intent: "publish",
                                  campaignId: campaign.id,
                                  campaignName: campaign.name,
                                })
                              }
                            >
                              Publish
                            </s-button>
                          )}
                          <s-button href={`/app/campaigns/${campaign.id}`} variant="secondary">
                            Edit
                          </s-button>
                          <s-button
                            type="button"
                            tone="critical"
                            variant="secondary"
                            onClick={() =>
                              setPending({
                                intent: "delete",
                                campaignId: campaign.id,
                                campaignName: campaign.name,
                              })
                            }
                          >
                            Delete
                          </s-button>
                        </s-stack>
                      </s-table-cell>
                    </s-table-row>
                  );
                })}
              </s-table-body>
            </s-table>
          )}
          {total > 0 ? (
            <s-stack direction="inline" gap="base">
              {hasPreviousPage ? (
                <s-link href={pageHref(page - 1, searchParams)}>Previous</s-link>
              ) : null}
              <s-text color="subdued">
                Page {page}
                {total ? ` · ${total} campaigns` : ""}
              </s-text>
              {hasNextPage ? (
                <s-link href={pageHref(page + 1, searchParams)}>Next</s-link>
              ) : null}
            </s-stack>
          ) : null}
        </s-section>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
