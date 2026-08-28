import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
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
  return { shopDomain: shop.shop_domain, shopName: shop.name };
};

export default function SettingsPage() {
  const { shopDomain } = useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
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
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
