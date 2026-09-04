import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { createCampaign, getCampaign, listCampaigns, updateCampaign } from "../lib/campaigns.server";
import { galleryItems } from "../lib/gallery";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { loadStorefrontBrand, applyStorefrontBrandToCampaign } from "../lib/brand-import.server";
import { getOrCreateDefaultVariant } from "../lib/variants.server";
import { documentCollectsPhone } from "@email-popup/schema";
import { parseLegalSettings, smsPublishBlocked } from "../lib/compliance";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";
import { AppEmbedSetupBanner } from "../components/ui";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop, admin, session } = await requireShop(request);
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaign") || "";
  const brandDone = url.searchParams.get("brand") === "1";
  const campaigns = await listCampaigns(shop.id);
  const campaign = campaignId ? await getCampaign(shop.id, campaignId) : null;
  const step = !campaign ? "template" : brandDone ? "publish" : "brand";
  const brand = step === "brand" ? await loadStorefrontBrand(admin) : { schemes: [], fonts: { display: null, body: null } };
  return {
    step,
    campaign,
    campaignsCount: campaigns.length,
    brand,
    shopDomain: shop.shop_domain,
    embedUrl: themeAppEmbedDeepLinkUrl(session.shop, process.env.SHOPIFY_API_KEY || ""),
    gallery: galleryItems(),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, admin, session } = await requireShop(request);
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
    throw embeddedRedirect(request, `/app/setup?campaign=${campaign.id}`);
  }

  if (intent === "import" || intent === "skip_brand") {
    const campaignId = String(form.get("campaignId") || "");
    const campaign = await getCampaign(shop.id, campaignId);
    if (!campaign) throw embeddedRedirect(request, "/app/setup");
    if (intent === "import") {
      const preview = await loadStorefrontBrand(admin);
      const schemeId = String(form.get("schemeId") || preview.schemes[0]?.id || "");
      const scheme = preview.schemes.find((item) => item.id === schemeId) || preview.schemes[0];
      if (scheme) {
        await applyStorefrontBrandToCampaign({
          shopId: shop.id,
          campaignId: campaign.id,
          campaignName: campaign.name,
          scheme,
          fonts: preview.fonts,
          actor: session.shop,
        });
      }
    }
    throw embeddedRedirect(request, `/app/setup?campaign=${campaign.id}&brand=1`);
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
  const { step, campaign, brand, gallery, embedUrl } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";

  return (
    <s-page heading="Set up your first popup">
      <s-stack direction="block" gap="large">
        <AppEmbedSetupBanner />
        <s-paragraph color="subdued">
          Template, then import from your storefront, then publish.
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
                      <s-button type="submit" variant={item.preselected ? "primary" : "secondary"} {...(busy ? { loading: true } : {})}>
                        Use template
                      </s-button>
                    </Form>
                  </s-stack>
                </s-box>
              ))}
            </s-grid>
          </s-section>
        ) : null}

        {step === "brand" && campaign ? (
          <s-section heading="Import from storefront">
            <s-paragraph>
              We read colours and fonts from your live theme and map them onto this popup.
              {brand.schemes.length > 1 ? " Pick the scheme that matches your store." : ""}
            </s-paragraph>
            {brand.fonts.display || brand.fonts.body ? (
              <s-paragraph color="subdued">
                Fonts: {brand.fonts.display || "—"} / {brand.fonts.body || "—"}
              </s-paragraph>
            ) : null}
            {brand.schemes.length === 0 ? (
              <s-stack direction="block" gap="base">
                <s-paragraph color="subdued">
                  We could not read colours from the theme. You can set them in the editor after publishing.
                </s-paragraph>
                <Form method="post">
                  <input type="hidden" name="intent" value="skip_brand" />
                  <input type="hidden" name="campaignId" value={campaign.id} />
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Continue
                  </s-button>
                </Form>
              </s-stack>
            ) : (
              <s-grid gridTemplateColumns="repeat(2, 1fr)" gap="base">
                {brand.schemes.map((scheme, index) => (
                  <s-box key={scheme.id} padding="base" border="base" borderRadius="base">
                    <s-stack direction="block" gap="small">
                      <s-heading>{scheme.label}</s-heading>
                      <s-stack direction="inline" gap="small">
                        {Object.values(scheme.colors).map((color) => (
                          <span
                            key={color}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 6,
                              background: color,
                              border: "1px solid #ddd",
                            }}
                          />
                        ))}
                      </s-stack>
                      <Form method="post">
                        <input type="hidden" name="intent" value="import" />
                        <input type="hidden" name="campaignId" value={campaign.id} />
                        <input type="hidden" name="schemeId" value={scheme.id} />
                        <s-button type="submit" variant={index === 0 ? "primary" : "secondary"} {...(busy ? { loading: true } : {})}>
                          Import from storefront
                        </s-button>
                      </Form>
                    </s-stack>
                  </s-box>
                ))}
              </s-grid>
            )}
          </s-section>
        ) : null}

        {step === "publish" && campaign ? (
          <s-section heading="Publish">
            <s-paragraph>
              {campaign.name} is ready. Publishing puts it on your storefront once the app embed is enabled.
            </s-paragraph>
            {embedUrl ? (
              <s-link href={embedUrl} target="_blank">
                Open theme editor
              </s-link>
            ) : null}
            <Form method="post">
              <input type="hidden" name="intent" value="publish" />
              <input type="hidden" name="campaignId" value={campaign.id} />
              <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                Publish
              </s-button>
            </Form>
          </s-section>
        ) : null}
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
