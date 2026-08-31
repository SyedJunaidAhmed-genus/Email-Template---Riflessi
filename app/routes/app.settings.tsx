import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation, useRouteLoaderData } from "react-router";
import type { Session } from "@shopify/shopify-api";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { updateShopSettings } from "../lib/shop.server";
import { bustCampaignsCache } from "../lib/delivery";
import { setShopMerchantPause } from "../lib/delivery.server";
import { formatPausedOn } from "../lib/dates";
import { AppEmbedSetupBanner } from "../components/ui";
import { APP_NAME } from "../constants/branding";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";
import { embeddedRedirect } from "../lib/embedded-app.server";

type AppLayoutData = {
  apiKey?: string;
  shop?: string;
  themeAppEmbedEnabled?: boolean;
};

function staffActor(session: Session): string {
  const id = session.onlineAccessInfo?.associated_user?.id;
  return id != null ? String(id) : session.shop;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  return {
    shopDomain: shop.shop_domain,
    shopName: shop.name,
    useShadowDom: shop.settings.use_shadow_dom === true,
    paused: shop.popups_paused_by_merchant,
    pausedAt: shop.popups_paused_at,
    timeZone: shop.iana_timezone,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session } = await requireShop(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  if (intent === "pause" || intent === "resume") {
    await setShopMerchantPause({
      shopId: shop.id,
      paused: intent === "pause",
      by: staffActor(session),
    });
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "appearance") {
    const useShadowDom = form.get("useShadowDom") === "on";
    await updateShopSettings(shop.id, { ...shop.settings, use_shadow_dom: useShadowDom });
    bustCampaignsCache(shop.id);
  }
  throw embeddedRedirect(request, "/app/settings");
};

export default function SettingsPage() {
  const { shopDomain, useShadowDom, paused, pausedAt, timeZone } = useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const embedUrl =
    layout?.shop && layout?.apiKey
      ? themeAppEmbedDeepLinkUrl(layout.shop, layout.apiKey)
      : null;
  const when = formatPausedOn(pausedAt, timeZone);

  return (
    <s-page heading="Settings">
      <s-stack direction="block" gap="base">
        <s-box
          padding="base"
          border="base"
          borderRadius="base"
          background={paused ? "subdued" : undefined}
        >
          <s-stack direction="block" gap="small">
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-heading>Popups</s-heading>
              <s-badge tone={paused ? "warning" : "success"}>{paused ? "Paused" : "Live"}</s-badge>
            </s-stack>
            {paused ? (
              <>
                <s-paragraph>
                  {when ? `Paused on ${when}. ` : ""}
                  No popups are showing on your storefront.
                </s-paragraph>
                <s-paragraph>
                  Your data is still collected for any signups already in progress.
                </s-paragraph>
                <Form method="post">
                  <input type="hidden" name="intent" value="resume" />
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Resume popups
                  </s-button>
                </Form>
              </>
            ) : (
              <>
                <s-paragraph>
                  Pausing stops all popups on your storefront immediately.
                  Your campaigns, designs and settings are kept exactly as they are.
                </s-paragraph>
                <Form method="post">
                  <input type="hidden" name="intent" value="pause" />
                  <s-button type="submit" {...(busy ? { loading: true } : {})}>
                    Pause popups
                  </s-button>
                </Form>
              </>
            )}
          </s-stack>
        </s-box>

        <AppEmbedSetupBanner />
        <s-section heading="Store">
          <s-paragraph>{shopDomain}</s-paragraph>
        </s-section>
        <s-section heading="Theme app embed">
          <s-paragraph>
            Popups render from the {APP_NAME} app embed. Enable it once in the
            theme editor, then publish a campaign.
          </s-paragraph>
          {embedUrl ? (
            <s-link href={embedUrl} target="_blank">
              Open theme editor
            </s-link>
          ) : null}
          <s-paragraph color="subdued">
            Status: {layout?.themeAppEmbedEnabled ? "Enabled" : "Not enabled yet"}
          </s-paragraph>
        </s-section>
        <s-section heading="Appearance">
          <Form method="post">
            <input type="hidden" name="intent" value="appearance" />
            <s-stack direction="block" gap="base">
              <s-checkbox
                name="useShadowDom"
                label="Use shadow DOM"
                checked={useShadowDom}
              />
              <s-paragraph color="subdued">
                If your theme is applying unintended styles to your popups, enabling this may help. Note that autofill may not work with shadow DOM, which could result in a decreased opt-in rate and/or list quality.
              </s-paragraph>
              <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                Save
              </s-button>
            </s-stack>
          </Form>
        </s-section>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
