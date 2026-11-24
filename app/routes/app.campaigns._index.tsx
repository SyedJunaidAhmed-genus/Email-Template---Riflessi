import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import {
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
  deleteCampaign,
  getCampaign,
  listCampaignsPage,
  parseCampaignListPage,
  updateCampaign,
} from "../lib/campaigns.server";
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
  if (url.searchParams.get("create") === "1") {
    throw embeddedRedirect(request, "/app/setup");
  }
  const page = parseCampaignListPage(url.searchParams.get("page"));
  const range = resolveRange("last_30", shop.iana_timezone);
  const [{ rows: campaigns, total }, facts] = await Promise.all([
    listCampaignsPage(shop.id, { page, limit: CAMPAIGN_LIST_PAGE_SIZE }),
    loadCampaignFacts(shop.id, range.start, range.end),
  ]);
  return {
    shop,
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

const CAMPAIGN_ACTIONS_CSS = `
.campaign-row-actions {
  display: inline-grid !important;
  grid-template-columns: 7rem 7rem 7rem !important;
  column-gap: 8px !important;
  align-items: center !important;
  justify-content: start !important;
  justify-items: stretch !important;
  width: max-content !important;
  max-width: 100%;
}
`;

export default function CampaignsIndex() {
  const {
    shop,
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

  return (
    <>
    <style>{CAMPAIGN_ACTIONS_CSS}</style>
    <s-page heading="Campaigns">
      <s-button
        slot="primary-action"
        variant="primary"
        type="button"
        onClick={() => navigate("/app/setup")}
      >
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
                <s-link href="/app/setup">Create a campaign</s-link>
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
                        <div className="campaign-row-actions">
                          {live ? (
                            <s-button
                              type="button"
                              variant="secondary"
                              inlineSize="fill"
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
                              variant="secondary"
                              inlineSize="fill"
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
                          <s-button
                            type="button"
                            variant="secondary"
                            inlineSize="fill"
                            onClick={() => navigate(`/app/campaigns/${campaign.id}`)}
                          >
                            Edit
                          </s-button>
                          <s-button
                            type="button"
                            tone="critical"
                            variant="secondary"
                            inlineSize="fill"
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
                        </div>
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
    </>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
