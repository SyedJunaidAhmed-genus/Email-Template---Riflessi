import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation, useRouteLoaderData } from "react-router";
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
import { listOnlineStoreThemes } from "../lib/theme-embed.server";
import { AppEmbedSetupBanner } from "../components/ui";
import { ThemeAppEmbedOnboarding } from "../components/theme-app-embed-onboarding";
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
  resolveSetupStep,
} from "../lib/setup-document";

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
  const [brand, shopLogoUrl, library, templates, rewards, themes] = await Promise.all([
    needsBrand ? loadStorefrontBrand(admin) : Promise.resolve(EMPTY_BRAND_IMPORT),
    needsLogo ? loadShopBrandLogo(admin) : Promise.resolve(""),
    needsLogo ? listShopImageLibrary(shop.id) : Promise.resolve([]),
    step === "template" ? listTemplates() : Promise.resolve([]),
    needsRewards ? listRewards(shop.id) : Promise.resolve([]),
    listOnlineStoreThemes(admin),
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
    shopDomain: session.shop,
    apiKey: process.env.SHOPIFY_API_KEY || "",
    themes,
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
    shopDomain,
    apiKey,
    themes,
    campaignsCount,
  } = useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as
    | { themeAppEmbedEnabled?: boolean }
    | undefined;
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const first = campaignsCount <= (campaign ? 1 : 0);
  const heading = first ? "Set up your first popup" : "Build a popup";

  return (
    <s-page heading={heading}>
      <s-stack direction="block" gap="large">
        <AppEmbedSetupBanner />
        <ThemeAppEmbedOnboarding
          shopDomain={shopDomain}
          apiKey={apiKey}
          themes={themes}
          liveThemeEnabled={layout?.themeAppEmbedEnabled}
        />
        <SetupStepper current={step} campaignId={campaign?.id} />

        {step === "template" ? (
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
                      <input type="hidden" name="intent" value="template" />
                      <input type="hidden" name="templateId" value={item.id} />
                      <input
                        type="hidden"
                        name="templateName"
                        value={`${item.skeleton.name} · ${item.skin.name}`}
                      />
                      <s-button
                        type="submit"
                        variant={item.preselected ? "primary" : "secondary"}
                        {...(busy ? { loading: true } : {})}
                      >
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
                      <input type="hidden" name="intent" value="template" />
                      <input type="hidden" name="templateId" value={template.id} />
                      <input type="hidden" name="templateName" value={template.name} />
                      <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                        Use template
                      </s-button>
                    </Form>
                  </s-stack>
                </s-box>
              ))}
            </s-grid>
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
          />
        ) : null}

        {step === "publish" && campaign && document ? (
          <s-grid gridTemplateColumns="minmax(280px, 1fr) minmax(280px, 1fr)" gap="large">
            <s-section heading="Publish">
              <s-paragraph>
                {campaign.name} is ready. Publishing puts it on your storefront once the app embed is
                enabled. Use the instructions above to choose a theme, turn the embed on, and save.
              </s-paragraph>
              <s-stack direction="inline" gap="base">
                <s-button href={`/app/setup?campaign=${campaign.id}&step=triggers`}>Previous</s-button>
                <Form method="post">
                  <input type="hidden" name="intent" value="publish" />
                  <input type="hidden" name="campaignId" value={campaign.id} />
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Publish
                  </s-button>
                </Form>
              </s-stack>
            </s-section>
            <CampaignPreview document={document} name={campaign.name} />
          </s-grid>
        ) : null}
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
