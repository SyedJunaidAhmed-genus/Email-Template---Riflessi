import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, useActionData, useLoaderData, useNavigate, useNavigation, useSubmit } from "react-router";
import { useEffect, useRef } from "react";
import { openUnpatchedWindow } from "../lib/open-editor-window";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import {
  deleteCampaign,
  getCampaign,
  updateCampaign,
} from "../lib/campaigns.server";
import { editorAppOrigin, editorUrl, mintEditorJwt } from "../lib/editor-token";
import { getOrCreateDefaultVariant, getVariant } from "../lib/variants.server";
import {
  addTestVariant,
  getOngoingAbTest,
  listCampaignVariants,
  loadVariantSubmitFacts,
  pickAbWinner,
  stopAbTest,
  testStats,
} from "../lib/ab-tests.server";
import { INCONCLUSIVE_COPY } from "../lib/ab-test";
import { editorGame } from "@email-popup/games";
import { documentCollectsPhone } from "@email-popup/schema";
import { parseLegalSettings, smsPublishBlocked } from "../lib/compliance";
import { DEFAULT_CAMPAIGN_CONFIG, type CampaignConfig } from "../lib/types";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { CampaignTriggers, triggersFromForm } from "../components/campaign-triggers";
import { CampaignTargeting, targetingFromForm } from "../components/campaign-targeting";
import { CampaignPreview } from "../components/campaign-preview";
import { campaignPreviewDocument } from "../lib/campaign-preview";
import { parseFrequency } from "../lib/frequency";
import { AppEmbedSetupBanner, StatusBadge } from "../components/ui";
import { createReward, listRewards } from "../lib/rewards.server";
import { REWARD_KINDS, UNIQUE_TRADEOFF } from "../lib/rewards";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  if (String(params.id) === "new") {
    throw embeddedRedirect(request, "/app/setup");
  }
  const campaign = await getCampaign(shop.id, String(params.id));
  if (!campaign) throw new Response("Not found", { status: 404 });
  const [rewards, variant, test] = await Promise.all([
    listRewards(shop.id),
    getOrCreateDefaultVariant({
      shopId: shop.id,
      campaignId: campaign.id,
      name: campaign.name,
    }),
    getOngoingAbTest(shop.id, campaign.id),
  ]);
  const variants = (await listCampaignVariants(shop.id, campaign.id)).filter((row) => row.status === "active");
  let ab: {
    startedAt: string;
    outcome: string;
    variantCount: number;
    rows: Array<{
      id: string;
      name: string;
      trafficWeight: number;
      gameName: string;
      probabilityToWin: number;
    }>;
  } | null = null;
  if (test && variants.length >= 2) {
    const facts = await loadVariantSubmitFacts(shop.id, campaign.id, test.startedAt.slice(0, 10));
    const stats = testStats({
      test,
      arms: variants.map((row) => ({
        id: row.id,
        impressions: facts[row.id]?.impressions ?? 0,
        submits: facts[row.id]?.submits ?? 0,
      })),
    });
    if (stats.outcome === "inconclusive" && test.outcome === "ongoing") {
      const { default: supabase } = await import("../db.server");
      await supabase
        .from("ab_tests")
        .update({ outcome: "inconclusive" })
        .eq("id", test.id)
        .eq("shop_id", shop.id);
    }
    ab = {
      startedAt: test.startedAt,
      outcome: stats.outcome,
      variantCount: variants.length,
      rows: variants.map((row) => ({
        id: row.id,
        name: row.name,
        trafficWeight: row.trafficWeight,
        gameName: editorGame(row.primaryGameId || "")?.meta.name ?? "—",
        probabilityToWin: Math.round(
          (stats.probabilities.find((item) => item.id === row.id)?.probability ?? 0) * 100,
        ),
      })),
    };
  }
  return {
    campaign,
    rewards,
    variants,
    ab,
    defaultVariantId: variant.id,
    previewDocument: campaignPreviewDocument({
      campaignId: campaign.id,
      name: campaign.name,
      config: campaign.config,
      document: variant.document,
    }),
  };
};

function configFromForm(form: FormData, current?: CampaignConfig): CampaignConfig {
  const triggerType = String(form.get("triggerType") || "delay");
  return {
    ...DEFAULT_CAMPAIGN_CONFIG,
    headline: String(form.get("headline") || DEFAULT_CAMPAIGN_CONFIG.headline),
    subheadline: String(form.get("subheadline") || ""),
    buttonText: String(form.get("buttonText") || DEFAULT_CAMPAIGN_CONFIG.buttonText),
    successMessage: String(
      form.get("successMessage") || DEFAULT_CAMPAIGN_CONFIG.successMessage,
    ),
    collectEmail: form.get("collectEmail") === "on",
    collectSms: form.get("collectSms") === "on",
    discountCode: String(form.get("discountCode") || ""),
    rewardId: String(form.get("rewardId") || ""),
    frequencyDays: Number(form.get("frequencyDays") || 7),
    trigger: {
      type: triggerType === "exit" || triggerType === "scroll" ? triggerType : "delay",
      delayMs: Number(form.get("delayMs") || 4000),
      scrollPercent: Number(form.get("scrollPercent") || 40),
    },
    design: {
      background: String(form.get("background") || "#ffffff"),
      text: String(form.get("text") || "#111111"),
      accent: String(form.get("accent") || "#111111"),
      overlay: String(form.get("overlay") || "rgba(0,0,0,0.45)"),
    },
    skeletonId: current?.skeletonId,
    skinId: current?.skinId,
    holdoutPercent: (() => {
      const raw = Number(form.get("holdoutPercent") ?? current?.holdoutPercent ?? DEFAULT_CAMPAIGN_CONFIG.holdoutPercent);
      return Number.isFinite(raw) ? Math.min(50, Math.max(0, raw)) : DEFAULT_CAMPAIGN_CONFIG.holdoutPercent;
    })(),
  };
}

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { shop, session, admin } = await requireShop(request);
  const campaignId = String(params.id);
  const form = await request.formData();
  const intent = String(form.get("intent") || "save");

  if (intent === "saveReward") {
    const kindRaw = String(form.get("kind") || "percentage");
    const kind = REWARD_KINDS.includes(kindRaw as (typeof REWARD_KINDS)[number])
      ? (kindRaw as (typeof REWARD_KINDS)[number])
      : "percentage";
    const reward = await createReward({
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      currency: shop.currency_code || "USD",
      name: String(form.get("rewardName") || "Welcome discount"),
      kind,
      value: kind === "message_only" || kind === "free_shipping" ? null : Number(form.get("value") || 10),
      codeMode: form.get("codeMode") === "shared" ? "shared" : "unique",
      sharedCode: String(form.get("sharedCode") || "") || null,
      codePrefix: String(form.get("codePrefix") || "WELCOME"),
      expiresAfterHours: form.get("expiresAfterHours")
        ? Number(form.get("expiresAfterHours"))
        : null,
      admin,
    });
    const campaign = await getCampaign(shop.id, campaignId);
    if (campaign) {
      await updateCampaign(shop.id, campaignId, {
        config: { ...campaign.config, rewardId: reward.id },
      });
    }
    return { success: "Reward saved and attached to this campaign." };
  }

  if (intent === "openEditor") {
    const campaign = await getCampaign(shop.id, campaignId);
    if (!campaign) throw new Response("Not found", { status: 404 });
    const requestedId = String(form.get("variantId") || "");
    const variant = requestedId
      ? await getVariant(shop.id, requestedId)
      : await getOrCreateDefaultVariant({
          shopId: shop.id,
          campaignId: campaign.id,
          name: campaign.name,
        });
    if (!variant || variant.campaign_id !== campaign.id) {
      throw new Response("Not found", { status: 404 });
    }
    const secret = process.env.EDITOR_TOKEN_SECRET || "";
    if (!secret) return { error: "Editor is not configured." };
    const userId = String(session.onlineAccessInfo?.associated_user?.id ?? session.id);
    const { token } = mintEditorJwt(
      { shopId: shop.id, variantId: variant.id, userId },
      secret,
    );
    const origin = editorAppOrigin(process.env.SHOPIFY_APP_URL, new URL(request.url).origin);
    return { editorUrl: editorUrl(origin, variant.id, token) };
  }

  if (intent === "delete") {
    await deleteCampaign(shop.id, campaignId);
    throw embeddedRedirect(request, "/app/campaigns");
  }

  if (intent === "addTestVariant") {
    const campaign = await getCampaign(shop.id, campaignId);
    if (!campaign) throw new Response("Not found", { status: 404 });
    await getOrCreateDefaultVariant({
      shopId: shop.id,
      campaignId: campaign.id,
      name: campaign.name,
    });
    await addTestVariant({
      shopId: shop.id,
      campaignId: campaign.id,
      campaignName: campaign.name,
    });
    return { success: "Test variant added." };
  }

  if (intent === "pickWinner") {
    const winnerId = String(form.get("variantId") || "");
    if (!winnerId) return { error: "Pick a variant." };
    await pickAbWinner({ shopId: shop.id, campaignId, variantId: winnerId });
    return { success: "Winner picked. The other variants are archived." };
  }

  if (intent === "stopTest") {
    await stopAbTest({ shopId: shop.id, campaignId });
    return { success: "Test stopped." };
  }

  if (intent === "publish" || intent === "pause") {
    if (intent === "publish") {
      const campaign = await getCampaign(shop.id, campaignId);
      const variant = campaign
        ? await getOrCreateDefaultVariant({
            shopId: shop.id,
            campaignId: campaign.id,
            name: campaign.name,
          })
        : null;
      const smsCapable =
        Boolean(campaign?.config.collectSms) ||
        Boolean(variant && documentCollectsPhone(variant.document));
      if (smsCapable) {
        const blocked = smsPublishBlocked(parseLegalSettings(shop.settings));
        if (blocked) return { error: blocked };
      }
    }
    await updateCampaign(shop.id, campaignId, {
      status: intent === "publish" ? "published" : "paused",
    });
    return { success: intent === "publish" ? "Campaign published." : "Campaign paused." };
  }

  await updateCampaign(shop.id, campaignId, {
    name: String(form.get("name") || "Campaign"),
    config: configFromForm(form, (await getCampaign(shop.id, campaignId))?.config),
    triggers: triggersFromForm(form),
    targeting: targetingFromForm(form),
    frequency: parseFrequency({
      reshowAfterCloseDays: Number(form.get("reshowAfterCloseDays")),
      suppressIfAnyPopupSeenDays: Number(form.get("suppressIfAnyPopupSeenDays")),
      preloadImages: form.get("preloadImages") === "on",
    }),
  });

  return { success: "Saved." };
};

function CampaignSaveActions({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave?: () => void;
}) {
  const navigate = useNavigate();
  return (
    <s-stack direction="inline" gap="base" justifyContent="end">
      <s-button type="button" variant="secondary" onClick={() => navigate("/app/campaigns")}>
        Cancel
      </s-button>
      <s-button
        type={onSave ? "button" : "submit"}
        variant="primary"
        {...(busy ? { loading: true } : {})}
        {...(onSave ? { onClick: onSave } : {})}
      >
        Save
      </s-button>
    </s-stack>
  );
}

export default function CampaignEditor() {
  const { campaign, rewards, variants, ab, previewDocument } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const editorWindowRef = useRef<Window | null>(null);
  const saveFormRef = useRef<HTMLFormElement>(null);
  const config = campaign.config;
  const busy = navigation.state !== "idle";
  const live = campaign.status === "published";

  useEffect(() => {
    const popup = editorWindowRef.current;
    if (actionData && "editorUrl" in actionData && actionData.editorUrl) {
      const url = actionData.editorUrl;
      editorWindowRef.current = null;
      if (popup && popup !== window && !popup.closed) {
        popup.location.replace(url);
        popup.focus();
        return;
      }
      openUnpatchedWindow(url);
      return;
    }
    if (actionData && "error" in actionData && popup && !popup.closed) {
      popup.close();
      editorWindowRef.current = null;
    }
  }, [actionData]);

  const captureEditorWindow = () => {
    editorWindowRef.current = openUnpatchedWindow("about:blank");
  };

  const runStatus = (intent: "publish" | "pause") => {
    submit({ intent }, { method: "post" });
  };

  const openDelete = () => {
    const modal = document.getElementById("campaign-delete") as
      | (HTMLElement & { showOverlay?: () => void })
      | null;
    modal?.showOverlay?.();
  };

  const closeDelete = () => {
    const modal = document.getElementById("campaign-delete") as
      | (HTMLElement & { hideOverlay?: () => void })
      | null;
    modal?.hideOverlay?.();
  };

  const confirmDelete = () => {
    submit({ intent: "delete" }, { method: "post" });
    closeDelete();
  };

  return (
    <s-page heading={campaign.name}>
      <s-link slot="breadcrumb-actions" href="/app/campaigns">
        Campaigns
      </s-link>
      <s-button
        slot="secondary-actions"
        variant="secondary"
        type="button"
        onClick={() => navigate("/app/campaigns")}
      >
        Cancel
      </s-button>
      <s-button
        slot="secondary-actions"
        type="button"
        {...(busy ? { loading: true } : {})}
        onClick={() => saveFormRef.current?.requestSubmit()}
      >
        Save
      </s-button>
      <s-button
        slot="primary-action"
        variant="primary"
        {...(busy ? { loading: true } : {})}
        onClick={() => runStatus(live ? "pause" : "publish")}
      >
        {live ? "Pause" : "Publish"}
      </s-button>
      <s-button slot="secondary-actions" variant="secondary" tone="critical" onClick={openDelete}>
        Delete
      </s-button>
      <s-modal
        id="campaign-delete"
        heading="Delete campaign?"
        size="small"
        onHide={closeDelete}
      >
        <s-paragraph>Delete {campaign.name}? This cannot be undone.</s-paragraph>
        <s-button slot="secondary-actions" onClick={closeDelete}>
          Cancel
        </s-button>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          {...(busy ? { loading: true } : {})}
          onClick={confirmDelete}
        >
          Delete campaign
        </s-button>
      </s-modal>
      <s-stack direction="block" gap="large">
        <s-stack direction="inline" gap="base" alignItems="center">
          <StatusBadge status={campaign.status} />
        </s-stack>
        <AppEmbedSetupBanner />
        {actionData && "success" in actionData && actionData.success ? (
          <s-banner tone="success">{actionData.success}</s-banner>
        ) : null}
        {actionData && "error" in actionData && actionData.error ? (
          <s-banner tone="critical">{actionData.error}</s-banner>
        ) : null}

        <s-grid gridTemplateColumns="minmax(0, 1fr) minmax(280px, 360px)" gap="large">
          <s-stack direction="block" gap="large">
        <Form method="post">
          <input type="hidden" name="intent" value="openEditor" />
          <s-button
            type="submit"
            variant="primary"
            {...(busy ? { loading: true } : {})}
            onClick={captureEditorWindow}
          >
            Open editor
          </s-button>
        </Form>

        {ab ? (
          <s-section
            heading={`Testing ${ab.variantCount} variants · Started ${new Date(ab.startedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
          >
            <s-stack direction="block" gap="base">
              <s-text>
                {ab.outcome === "winner"
                  ? "Winner"
                  : ab.outcome === "inconclusive"
                    ? "Inconclusive"
                    : ab.outcome === "stopped"
                      ? "Stopped"
                      : "Ongoing"}
              </s-text>
              {ab.outcome === "inconclusive" ? (
                <s-banner tone="info">{INCONCLUSIVE_COPY}</s-banner>
              ) : null}
              <s-table>
                <s-table-header-row>
                  <s-table-header>Variant</s-table-header>
                  <s-table-header>Traffic</s-table-header>
                  <s-table-header>Game</s-table-header>
                  <s-table-header>Probability to win</s-table-header>
                  <s-table-header></s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {ab.rows.map((row) => (
                    <s-table-row key={row.id}>
                      <s-table-cell>{row.name}</s-table-cell>
                      <s-table-cell>{row.trafficWeight}%</s-table-cell>
                      <s-table-cell>{row.gameName}</s-table-cell>
                      <s-table-cell>{row.probabilityToWin}% probability to win</s-table-cell>
                      <s-table-cell>
                        <s-stack direction="inline" gap="small">
                          <Form method="post">
                            <input type="hidden" name="intent" value="openEditor" />
                            <input type="hidden" name="variantId" value={row.id} />
                            <s-button
                              type="submit"
                              {...(busy ? { loading: true } : {})}
                              onClick={captureEditorWindow}
                            >
                              Edit
                            </s-button>
                          </Form>
                          <Form method="post">
                            <input type="hidden" name="intent" value="pickWinner" />
                            <input type="hidden" name="variantId" value={row.id} />
                            <s-button type="submit" {...(busy ? { loading: true } : {})}>
                              Pick as winner
                            </s-button>
                          </Form>
                        </s-stack>
                      </s-table-cell>
                    </s-table-row>
                  ))}
                </s-table-body>
              </s-table>
              <s-stack direction="inline" gap="base">
                <Form method="post">
                  <input type="hidden" name="intent" value="addTestVariant" />
                  <s-button type="submit" {...(busy ? { loading: true } : {})}>
                    + Add test variant
                  </s-button>
                </Form>
                <s-text color="subdued">Pick a winner to start a new test</s-text>
                <Form method="post">
                  <input type="hidden" name="intent" value="stopTest" />
                  <s-button type="submit" tone="critical" variant="tertiary" {...(busy ? { loading: true } : {})}>
                    Stop test
                  </s-button>
                </Form>
              </s-stack>
            </s-stack>
          </s-section>
        ) : (
          <s-section heading="A/B test">
            <s-stack direction="block" gap="base">
              <s-text color="subdued">
                {variants.length < 2
                  ? "Add a second variant to start a test. Traffic splits evenly."
                  : "No test is running. Add a variant to start one."}
              </s-text>
              <Form method="post">
                <input type="hidden" name="intent" value="addTestVariant" />
                <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                  + Add test variant
                </s-button>
              </Form>
            </s-stack>
          </s-section>
        )}

        <Form method="post" ref={saveFormRef}>
          <input type="hidden" name="intent" value="save" />
          <s-stack direction="block" gap="large">
          <s-section heading="Content">
            <s-stack direction="block" gap="base">
              <s-text-field
                name="name"
                label="Campaign name"
                value={campaign.name}
              />
              <s-text-field
                name="headline"
                label="Headline"
                value={config.headline}
              />
              <s-text-field
                name="subheadline"
                label="Subheadline"
                value={config.subheadline}
              />
              <s-text-field
                name="buttonText"
                label="Button text"
                value={config.buttonText}
              />
              <s-text-field
                name="successMessage"
                label="Success message"
                value={config.successMessage}
              />
              <input type="hidden" name="discountCode" value={config.discountCode} />
            </s-stack>
          </s-section>

          <s-section heading="Fields">
            <s-stack direction="block" gap="base">
              <s-checkbox
                name="collectEmail"
                label="Collect email"
                checked={config.collectEmail}
              />
              <s-checkbox
                name="collectSms"
                label="Collect SMS / phone"
                checked={config.collectSms}
              />
            </s-stack>
          </s-section>

          <CampaignTriggers initial={campaign.triggers} />
          <CampaignTargeting initial={campaign.targeting} />

          <s-section heading="Reward">
            <s-stack direction="block" gap="base">
              <s-text color="subdued">{UNIQUE_TRADEOFF}</s-text>
              <s-select name="rewardId" label="Reward for this campaign" value={config.rewardId || ""}>
                <s-option value="">None</s-option>
                {rewards.map((reward) => (
                  <s-option key={reward.id} value={reward.id}>
                    {reward.name} ({reward.codeMode})
                  </s-option>
                ))}
              </s-select>
            </s-stack>
          </s-section>

          <s-section heading="Holdout">
            <s-stack direction="block" gap="base">
              <s-text-field
                name="holdoutPercent"
                label="Holdout %"
                value={String(config.holdoutPercent)}
              />
              {Number(config.holdoutPercent) > 10 ? (
                <s-banner tone="warning">
                  You are giving up popups for 1 in 10 visitors to measure this. 5% is usually enough.
                </s-banner>
              ) : null}
            </s-stack>
          </s-section>

          <s-section heading="Frequency">
            <s-stack direction="block" gap="base">
              <s-text-field
                name="reshowAfterCloseDays"
                label="Do not show this popup again for (days) after close"
                value={String(campaign.frequency.reshowAfterCloseDays)}
              />
              <s-text-field
                name="suppressIfAnyPopupSeenDays"
                label="Do not show any popup for (days) after this visitor saw one"
                value={String(campaign.frequency.suppressIfAnyPopupSeenDays)}
              />
              <s-checkbox
                name="preloadImages"
                label="Wait for images before showing"
                checked={campaign.frequency.preloadImages}
              />
            </s-stack>
          </s-section>

          <s-section heading="Design">
            <s-stack direction="block" gap="base">
              <s-text-field name="background" label="Background" value={config.design.background} />
              <s-text-field name="text" label="Text color" value={config.design.text} />
              <s-text-field name="accent" label="Button color" value={config.design.accent} />
              <s-text-field name="overlay" label="Overlay" value={config.design.overlay} />
            </s-stack>
          </s-section>

          <CampaignSaveActions busy={busy} />
          </s-stack>
        </Form>

        <Form method="post">
          <input type="hidden" name="intent" value="saveReward" />
          <s-section heading="New reward">
            <s-stack direction="block" gap="base">
              <s-text-field name="rewardName" label="Name" value="Welcome discount" />
              <s-select name="kind" label="Kind" value="percentage">
                <s-option value="percentage">Percentage</s-option>
                <s-option value="fixed_amount">Fixed amount</s-option>
                <s-option value="free_shipping">Free shipping</s-option>
                <s-option value="message_only">Message only</s-option>
              </s-select>
              <s-text-field name="value" label="Value (percent or amount)" value="10" />
              <s-select name="codeMode" label="Code mode" value="unique">
                <s-option value="unique">Unique (one code per subscriber)</s-option>
                <s-option value="shared">Shared (one code for everyone)</s-option>
              </s-select>
              <s-text color="subdued">{UNIQUE_TRADEOFF}</s-text>
              <s-text-field name="codePrefix" label="Unique code prefix" value="WELCOME" />
              <s-text-field name="sharedCode" label="Shared code (if shared)" value="" />
              <s-button type="submit" variant="secondary" {...(busy ? { loading: true } : {})}>
                Create reward
              </s-button>
            </s-stack>
          </s-section>
        </Form>

        <s-section heading="Campaign">
          <s-stack direction="inline" gap="base">
            <s-button
              type="button"
              variant="primary"
              {...(busy ? { loading: true } : {})}
              onClick={() => runStatus(live ? "pause" : "publish")}
            >
              {live ? "Pause" : "Publish"}
            </s-button>
            <s-button type="button" variant="secondary" tone="critical" onClick={openDelete}>
              Delete campaign
            </s-button>
          </s-stack>
        </s-section>
          </s-stack>
          <CampaignPreview document={previewDocument} name={campaign.name} />
        </s-grid>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
