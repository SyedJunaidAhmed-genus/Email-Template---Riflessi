import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation, useRouteLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { updateShopSettings } from "../lib/shop.server";
import { bustCampaignsCache } from "../lib/delivery";
import { AppEmbedSetupBanner } from "../components/ui";
import { APP_NAME } from "../constants/branding";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";

type AppLayoutData = {
  apiKey?: string;
  shop?: string;
  themeAppEmbedEnabled?: boolean;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  return {
    shopDomain: shop.shop_domain,
    shopName: shop.name,
    useShadowDom: shop.settings.use_shadow_dom === true,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await requireShop(request);
  const form = await request.formData();
  const useShadowDom = form.get("useShadowDom") === "on";
  await updateShopSettings(shop.id, { ...shop.settings, use_shadow_dom: useShadowDom });
  bustCampaignsCache(shop.id);
  return { ok: true };
};

export default function SettingsPage() {
  const { shopDomain, useShadowDom } = useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const embedUrl =
    layout?.shop && layout?.apiKey
      ? themeAppEmbedDeepLinkUrl(layout.shop, layout.apiKey)
      : null;

  return (
    <s-page heading="Settings">
      <s-stack direction="block" gap="base">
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
