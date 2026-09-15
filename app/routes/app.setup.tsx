import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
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
import { parseLegalSettings, smsPublishBlocked } from "../lib/compliance";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";
import { AppEmbedSetupBanner } from "../components/ui";
import { SetupWizard } from "../components/setup-wizard";
import { CampaignPreview } from "../components/campaign-preview";
import {
  parsePopupDocumentJson,
  resolveSetupStep,
  SETUP_STEP_LABELS,
  SETUP_STEPS,
  type SetupStep,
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
  const needsBrand = step === "theme" || step === "logo" || step === "button";
  const [brand, shopLogoUrl, library, templates] = await Promise.all([
    needsBrand ? loadStorefrontBrand(admin) : Promise.resolve(EMPTY_BRAND_IMPORT),
    step === "logo" ? loadShopBrandLogo(admin) : Promise.resolve(""),
    step === "logo" ? listShopImageLibrary(shop.id) : Promise.resolve([]),
    step === "template" ? listTemplates() : Promise.resolve([]),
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
    shopDomain: shop.shop_domain,
    embedUrl: themeAppEmbedDeepLinkUrl(session.shop, process.env.SHOPIFY_API_KEY || ""),
    gallery: galleryItems(),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session } = await requireShop(request);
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
        throw embeddedRedirect(request, `/app/settings`);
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
    embedUrl,
    campaignsCount,
  } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const first = campaignsCount <= (campaign ? 1 : 0);
  const heading = first ? "Set up your first popup" : "Create a popup";

  return (
    <s-page heading={heading}>
      <s-stack direction="block" gap="large">
        <AppEmbedSetupBanner />
        <SetupStepper current={step} />
        <s-paragraph color="subdued">
          Template, then customize theme, logo, and floating button, then publish.
        </s-paragraph>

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

        {campaign && document && (step === "theme" || step === "logo" || step === "button") ? (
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
              <s-stack direction="inline" gap="base">
                <s-button href={`/app/setup?campaign=${campaign.id}&step=button`}>Previous</s-button>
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

function SetupStepper({ current }: { current: SetupStep }) {
  const index = SETUP_STEPS.indexOf(current);
  return (
    <s-stack direction="inline" gap="small">
      {SETUP_STEPS.map((step, stepIndex) => (
        <s-stack key={step} direction="inline" gap="small">
          <s-badge
            tone={stepIndex < index ? "success" : stepIndex === index ? "info" : "neutral"}
          >
            {stepIndex + 1}. {SETUP_STEP_LABELS[step]}
          </s-badge>
        </s-stack>
      ))}
    </s-stack>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
