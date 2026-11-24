import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
import { useRef } from "react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { documentCollectsPhone } from "@email-popup/schema";
import { requireShop } from "../lib/require-shop.server";
import {
  createCampaign,
  getCampaign,
  listCampaigns,
  listTemplates,
  updateCampaign,
} from "../lib/campaigns.server";
import { galleryItems } from "../lib/gallery";
import { embeddedRedirect } from "../lib/embedded-app.server";
import {
  loadShopBrandLogo,
  loadStorefrontBrand,
  listShopImageLibrary,
} from "../lib/brand-import.server";
import { EMPTY_BRAND_IMPORT } from "../lib/brand-import";
import { getOrCreateDefaultVariant, saveVariantDocument } from "../lib/variants.server";
import { parseLegalSettings, legalSettingsPatch, smsPublishBlocked } from "../lib/compliance";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";
import { AppEmbedSetupBanner } from "../components/ui";
import { SetupWizard } from "../components/setup-wizard";
import { SetupStepper } from "../components/setup-flow-steps";
import { CampaignPreview } from "../components/campaign-preview";
import { SHOP_POLICIES_QUERY } from "../graphql/admin";
import { updateShopSettings } from "../lib/shop.server";
import { createReward, listRewards } from "../lib/rewards.server";
import { REWARD_KINDS } from "../lib/rewards";
import { triggersFromForm } from "../components/campaign-triggers";
import {
  parsePopupDocumentJson,
  previousSetupStep,
  resolveSetupStep,
} from "../lib/setup-document";

const SETUP_LAYOUT_CSS = `
.template-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: stretch;
}
.template-card {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 100%;
  box-sizing: border-box;
  padding: 16px;
  border: 1px solid var(--p-color-border);
  border-radius: var(--p-border-radius-200, 12px);
  background: var(--p-color-bg-surface);
}
.template-card-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 44px;
}
.template-card-badge {
  min-height: 20px;
}
.template-card img {
  width: 100%;
  height: 140px;
  object-fit: cover;
  border-radius: 8px;
}
.template-card-action {
  position: absolute;
  left: 16px;
  bottom: 16px;
}
`;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop, admin, session } = await requireShop(request);
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaign") || "";
  const campaigns = await listCampaigns(shop.id);
  const campaign = campaignId ? await getCampaign(shop.id, campaignId) : null;
  const step = resolveSetupStep({
    hasCampaign: Boolean(campaign),
    step: url.searchParams.get("step"),
    brandDone: url.searchParams.get("brand") === "1",
  });
  const variant = campaign
    ? await getOrCreateDefaultVariant({
        shopId: shop.id,
        campaignId: campaign.id,
        name: campaign.name,
      })
    : null;
  const needsBrand = step === "theme";
  const needsLogo = step === "logo";
  const needsRewards = step === "reward";
  const [brand, shopLogoUrl, library, templates, rewards] = await Promise.all([
    needsBrand ? loadStorefrontBrand(admin) : Promise.resolve(EMPTY_BRAND_IMPORT),
    needsLogo ? loadShopBrandLogo(admin) : Promise.resolve(""),
    needsLogo ? listShopImageLibrary(shop.id) : Promise.resolve([]),
    step === "template" ? listTemplates() : Promise.resolve([]),
    needsRewards ? listRewards(shop.id) : Promise.resolve([]),
  ]);
  return {
    step,
    campaign,
    document: variant?.document ?? null,
    campaignsCount: campaigns.length,
    brand,
    shopLogoUrl,
    library,
    templates,
    rewards,
    legal: parseLegalSettings(shop.settings),
    shopDomain: shop.shop_domain,
    embedUrl: themeAppEmbedDeepLinkUrl(session.shop, process.env.SHOPIFY_API_KEY || ""),
    gallery: galleryItems(),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, admin } = await requireShop(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");

  if (intent === "template") {
    const templateId = String(form.get("templateId") || "");
    const templateName = String(form.get("templateName") || "New campaign");
    const campaign = await createCampaign({
      shopId: shop.id,
      templateId: templateId || null,
      name: templateName,
    });
    await getOrCreateDefaultVariant({
      shopId: shop.id,
      campaignId: campaign.id,
      name: campaign.name,
    });
    throw embeddedRedirect(request, `/app/setup?campaign=${campaign.id}&step=theme`);
  }

  if (intent === "import_storefront") {
    const campaignId = String(form.get("campaignId") || "");
    const campaign = campaignId ? await getCampaign(shop.id, campaignId) : null;
    if (campaign) {
      const variant = await getOrCreateDefaultVariant({
        shopId: shop.id,
        campaignId: campaign.id,
        name: campaign.name,
      });
      const document = parsePopupDocumentJson(String(form.get("document") || ""), variant.document);
      await saveVariantDocument({
        shopId: shop.id,
        variantId: variant.id,
        document,
        createdBy: session.shop,
        label: "Setup",
      });
      await updateCampaign(shop.id, campaign.id, {
        config: {
          ...campaign.config,
          collectEmail: form.get("collectEmail") === "on",
          collectSms: form.get("collectSms") === "on",
        },
      });
    }
    try {
      const response = await admin.graphql(SHOP_POLICIES_QUERY);
      const json = (await response.json()) as {
        data?: {
          shop?: {
            name?: string;
            shopPolicies?: Array<{ type?: string; url?: string }>;
          };
        };
      };
      const policies = json.data?.shop?.shopPolicies ?? [];
      const terms =
        policies.find((item) => String(item.type).toLowerCase().includes("terms"))?.url || "";
      const privacy =
        policies.find((item) => String(item.type).toLowerCase().includes("privacy"))?.url || "";
      const current = parseLegalSettings(shop.settings);
      await updateShopSettings(shop.id, {
        ...shop.settings,
        ...legalSettingsPatch({
          ...current,
          legalName: json.data?.shop?.name || current.legalName,
          termsUrl: terms || current.termsUrl,
          privacyUrl: privacy || current.privacyUrl,
          complianceConfirmed: false,
        }),
      });
    } catch {
      /* keep existing fields */
    }
    throw embeddedRedirect(request, `/app/setup?campaign=${campaignId}&step=collection`);
  }

  if (intent === "saveReward") {
    const campaignId = String(form.get("campaignId") || "");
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
    throw embeddedRedirect(request, `/app/setup?campaign=${campaignId}&step=reward`);
  }

  if (intent === "save") {
    const campaignId = String(form.get("campaignId") || "");
    const campaign = await getCampaign(shop.id, campaignId);
    if (!campaign) throw embeddedRedirect(request, "/app/setup");
    const variant = await getOrCreateDefaultVariant({
      shopId: shop.id,
      campaignId: campaign.id,
      name: campaign.name,
    });
    const document = parsePopupDocumentJson(String(form.get("document") || ""), variant.document);
    await saveVariantDocument({
      shopId: shop.id,
      variantId: variant.id,
      document,
      createdBy: session.shop,
      label: "Setup",
    });
    const flow = String(form.get("flow") || "document");
    if (flow === "collection") {
      await updateCampaign(shop.id, campaign.id, {
        config: {
          ...campaign.config,
          collectEmail: form.get("collectEmail") === "on",
          collectSms: form.get("collectSms") === "on",
        },
      });
      await updateShopSettings(shop.id, {
        ...shop.settings,
        ...legalSettingsPatch({
          legalName: String(form.get("legalName") || "").trim(),
          termsUrl: String(form.get("termsUrl") || "").trim(),
          privacyUrl: String(form.get("privacyUrl") || "").trim(),
          complianceConfirmed: form.get("complianceConfirmed") === "on",
        }),
      });
    }
    if (flow === "reward") {
      await updateCampaign(shop.id, campaign.id, {
        config: { ...campaign.config, rewardId: String(form.get("rewardId") || "") },
      });
    }
    if (flow === "triggers") {
      await updateCampaign(shop.id, campaign.id, { triggers: triggersFromForm(form) });
    }
    const nextStep = String(form.get("nextStep") || "publish");
    throw embeddedRedirect(request, `/app/setup?campaign=${campaign.id}&step=${nextStep}`);
  }

  if (intent === "publish") {
    const campaignId = String(form.get("campaignId") || "");
    const campaign = await getCampaign(shop.id, campaignId);
    if (!campaign) throw embeddedRedirect(request, "/app/setup");
    const variant = await getOrCreateDefaultVariant({
      shopId: shop.id,
      campaignId: campaign.id,
      name: campaign.name,
    });
    const smsCapable =
      Boolean(campaign.config.collectSms) || documentCollectsPhone(variant.document);
    if (smsCapable) {
      const blocked = smsPublishBlocked(parseLegalSettings(shop.settings));
      if (blocked) {
        throw embeddedRedirect(request, `/app/setup?campaign=${campaign.id}&step=collection`);
      }
    }
    await updateCampaign(shop.id, campaign.id, { status: "published" });
    throw embeddedRedirect(request, `/app/campaigns/${campaign.id}`);
  }

  throw embeddedRedirect(request, "/app/setup");
};

export default function SetupPage() {
  const {
    step,
    campaign,
    document,
    brand,
    shopLogoUrl,
    library,
    gallery,
    templates,
    rewards,
    legal,
    embedUrl,
    campaignsCount,
  } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const stepFormRef = useRef<HTMLFormElement>(null);
  const publishFormRef = useRef<HTMLFormElement>(null);
  const first = campaignsCount <= (campaign ? 1 : 0);
  const heading = first ? "Set up your first popup" : "Build a popup";
  const editingStep = Boolean(campaign && document && step !== "template" && step !== "publish");
  const publishing = Boolean(step === "publish" && campaign && document);
  const previous = previousSetupStep(step);
  const backHref =
    previous && campaign ? `/app/setup?campaign=${campaign.id}&step=${previous}` : "/app/campaigns";

  return (
    <>
    <style>{SETUP_LAYOUT_CSS}</style>
    <s-page heading={heading}>
      {editingStep ? (
        <s-button slot="secondary-actions" variant="secondary" href={backHref}>
          {previous ? "Previous" : "Cancel"}
        </s-button>
      ) : null}
      {editingStep ? (
        <s-button
          slot="primary-action"
          variant="primary"
          {...(busy ? { loading: true } : {})}
          onClick={() => stepFormRef.current?.requestSubmit()}
        >
          Next
        </s-button>
      ) : null}
      {publishing && campaign ? (
        <s-button
          slot="secondary-actions"
          variant="secondary"
          href={`/app/setup?campaign=${campaign.id}&step=triggers`}
        >
          Previous
        </s-button>
      ) : null}
      {publishing ? (
        <s-button
          slot="primary-action"
          variant="primary"
          {...(busy ? { loading: true } : {})}
          onClick={() => publishFormRef.current?.requestSubmit()}
        >
          Publish
        </s-button>
      ) : null}
      <s-stack direction="block" gap="large">
        <AppEmbedSetupBanner />
        <SetupStepper current={step} campaignId={campaign?.id} />

        {step === "template" ? (
          <s-section heading="Start from a template">
            <s-paragraph color="subdued">
              Thirty templates: six flows and five looks. Phone always comes after email.
            </s-paragraph>
            <div className="template-grid">
              {gallery.map((item) => (
                <div key={item.id} className="template-card">
                  <div className="template-card-body">
                    <div className="template-card-badge">
                      {item.badge ? <s-text>{item.badge}</s-text> : null}
                    </div>
                    <img src={item.skin.thumbnail} alt="" width={320} height={140} />
                    <s-heading>
                      {item.skeleton.name} · {item.skin.name}
                    </s-heading>
                    <s-text color="subdued">{item.skeleton.description}</s-text>
                  </div>
                  <div className="template-card-action">
                    <Form method="post">
                      <input type="hidden" name="intent" value="template" />
                      <input type="hidden" name="templateId" value={item.id} />
                      <input
                        type="hidden"
                        name="templateName"
                        value={`${item.skeleton.name} · ${item.skin.name}`}
                      />
                      <s-button type="submit" variant="secondary" {...(busy ? { loading: true } : {})}>
                        Use template
                      </s-button>
                    </Form>
                  </div>
                </div>
              ))}
              {templates.map((template) => (
                <div key={template.id} className="template-card">
                  <div className="template-card-body">
                    <s-heading>{template.name}</s-heading>
                    <s-text color="subdued">{template.description}</s-text>
                  </div>
                  <div className="template-card-action">
                    <Form method="post">
                      <input type="hidden" name="intent" value="template" />
                      <input type="hidden" name="templateId" value={template.id} />
                      <input type="hidden" name="templateName" value={template.name} />
                      <s-button type="submit" variant="secondary" {...(busy ? { loading: true } : {})}>
                        Use template
                      </s-button>
                    </Form>
                  </div>
                </div>
              ))}
            </div>
          </s-section>
        ) : null}

        {campaign && document && step !== "template" && step !== "publish" ? (
          <SetupWizard
            key={`${campaign.id}-${step}`}
            step={step}
            campaignId={campaign.id}
            campaignName={campaign.name}
            document={document}
            brand={brand}
            shopLogoUrl={shopLogoUrl}
            library={library}
            busy={busy}
            collectEmail={campaign.config.collectEmail}
            collectSms={campaign.config.collectSms}
            legal={legal}
            rewards={rewards}
            rewardId={campaign.config.rewardId}
            triggers={campaign.triggers}
            formRef={stepFormRef}
          />
        ) : null}

        {step === "publish" && campaign && document ? (
          <s-grid gridTemplateColumns="minmax(280px, 1fr) minmax(280px, 1fr)" gap="large">
            <s-section heading="Publish">
              <s-paragraph>
                {campaign.name} is ready. Publishing puts it on your storefront once the app embed is
                enabled.
              </s-paragraph>
              {embedUrl ? (
                <s-link href={embedUrl} target="_blank">
                  Open theme editor
                </s-link>
              ) : null}
              <Form method="post" ref={publishFormRef}>
                <input type="hidden" name="intent" value="publish" />
                <input type="hidden" name="campaignId" value={campaign.id} />
                <s-stack direction="inline" gap="base">
                  <s-button variant="secondary" href={`/app/setup?campaign=${campaign.id}&step=triggers`}>
                    Previous
                  </s-button>
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Publish
                  </s-button>
                </s-stack>
              </Form>
            </s-section>
            <CampaignPreview document={document} name={campaign.name} />
          </s-grid>
        ) : null}
      </s-stack>
    </s-page>
    </>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
