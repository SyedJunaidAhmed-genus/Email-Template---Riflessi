import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import {
  Form,
  isRouteErrorResponse,
  useActionData,
  useLoaderData,
  useNavigation,
  useRouteError,
  useSubmit,
} from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { updateShopSettings } from "../lib/shop.server";
import {
  beginKlaviyoOAuth,
  connectKlaviyoWithApiKey,
  disconnectKlaviyo,
  embedQueryFromRequest,
  getKlaviyoAccount,
  isKlaviyoOAuthConfigured,
  listConnectedKlaviyoLists,
  saveKlaviyoListBindings,
  type KlaviyoList,
} from "../lib/klaviyo.server";
import { KLAVIYO_LIST_HELP } from "../lib/klaviyo-sync";
import { enqueueJob } from "../lib/jobs.server";
import { klaviyoOauthReturnCopy } from "../lib/shopify-admin-url";
import {
  COUNTRY_TAG_OPTIONS,
  TAG_COUNTRY_LABEL,
  TAG_CUSTOMERS_LABEL,
  TAG_ORDERS_LABEL,
  disabledShopifyTagSettings,
  parseShopifyTagSettings,
  shopifyTagSettingsPatch,
} from "../lib/shopify-tags";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const klaviyoQuery = url.searchParams.get("klaviyo");
  const reason = url.searchParams.get("reason");
  const oauthFlash = klaviyoOauthReturnCopy(klaviyoQuery, reason);
  const oauthConnected = klaviyoQuery === "connected";
  let account = null;
  let lists: KlaviyoList[] = [];
  let loadError: string | null = null;
  try {
    account = await getKlaviyoAccount(shop.id);
    if (oauthConnected && account?.connected) {
      lists = await listConnectedKlaviyoLists(shop.id).catch(() => []);
    }
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load Klaviyo.";
  }
  return {
    account,
    lists,
    shopify: parseShopifyTagSettings(shop.settings),
    oauthConfigured: isKlaviyoOAuthConfigured(),
    oauthConnected,
    oauthFlash,
    loadError,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await requireShop(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "save");

  if (intent === "shopify_disable") {
    await updateShopSettings(shop.id, {
      ...shop.settings,
      ...shopifyTagSettingsPatch(disabledShopifyTagSettings()),
    });
    return { success: "Shopify tagging disabled." };
  }

  if (intent === "shopify_save") {
    await updateShopSettings(shop.id, {
      ...shop.settings,
      ...shopifyTagSettingsPatch({
        tagCustomers: form.get("tagCustomers") === "on",
        tagDrivenOrders: form.get("tagDrivenOrders") === "on",
        tagCountry: parseShopifyTagSettings({
          tag_country: String(form.get("tagCountry") || "dont_tag"),
        }).tagCountry,
      }),
    });
    return { success: "Shopify tagging saved." };
  }

  if (intent === "disconnect") {
    await disconnectKlaviyo(shop.id);
    return { success: "Klaviyo disconnected." };
  }

  if (intent === "oauth_start") {
    try {
      const authorizeUrl = await beginKlaviyoOAuth({
        shopId: shop.id,
        shopDomain: shop.shop_domain,
        embedQuery: embedQueryFromRequest(request),
      });
      return { authorizeUrl };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "Could not start Klaviyo OAuth.",
      };
    }
  }

  if (intent === "connect_key") {
    const apiKey = String(form.get("apiKey") || "").trim();
    if (!apiKey) return { error: "Paste a Klaviyo private API key." };
    try {
      const lists = await connectKlaviyoWithApiKey({ shopId: shop.id, apiKey });
      await enqueueJob({
        shopId: shop.id,
        shopDomain: shop.shop_domain,
        type: "klaviyo_flush",
      });
      return {
        lists,
        success: "Klaviyo connected. Choose lists, then save. Pending emails will sync shortly.",
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "Could not reach Klaviyo.",
      };
    }
  }

  if (intent === "loadLists") {
    try {
      const lists = await listConnectedKlaviyoLists(shop.id);
      return { lists };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "Could not load Klaviyo lists.",
      };
    }
  }

  if (intent === "saveLists") {
    try {
      await saveKlaviyoListBindings({
        shopId: shop.id,
        emailListId: String(form.get("emailListId") || ""),
        smsListId: String(form.get("smsListId") || ""),
      });
      await enqueueJob({
        shopId: shop.id,
        shopDomain: shop.shop_domain,
        type: "klaviyo_flush",
      });
      return { success: "Klaviyo lists saved. Pending emails will sync shortly." };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "Could not save Klaviyo lists.",
      };
    }
  }

  return { error: "Unknown action." };
};

export default function IntegrationsPage() {
  const {
    account,
    lists: loaderLists,
    shopify,
    oauthConfigured,
    oauthConnected,
    oauthFlash,
    loadError,
  } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>() as
    | {
        error?: string;
        success?: string;
        lists?: KlaviyoList[];
        authorizeUrl?: string;
      }
    | undefined;
  const navigation = useNavigation();
  const submit = useSubmit();
  const busy = navigation.state !== "idle";
  const lists = actionData?.lists ?? loaderLists;
  const connected = Boolean(account?.connected);
  const editing = Boolean(actionData?.lists) || (oauthConnected && connected);
  const flash =
    actionData?.error
      ? { heading: "Klaviyo could not connect", message: actionData.error, tone: "critical" as const }
      : actionData?.success
        ? { heading: "Saved", message: actionData.success, tone: "success" as const }
        : oauthFlash;
  const warning = !flash && (loadError || account?.lastError);

  useEffect(() => {
    if (!actionData?.authorizeUrl) return;
    const target = window.top ?? window;
    target.location.href = actionData.authorizeUrl;
  }, [actionData?.authorizeUrl]);

  return (
    <s-page heading="Integrations">
      <s-stack direction="block" gap="large">
        <s-section heading="Shopify">
          <Form method="post">
            <input type="hidden" name="intent" value="shopify_save" />
            <s-stack direction="block" gap="base">
              <s-checkbox
                name="tagCustomers"
                label={TAG_CUSTOMERS_LABEL}
                checked={shopify.tagCustomers}
              />
              <s-checkbox
                name="tagDrivenOrders"
                label={TAG_ORDERS_LABEL}
                checked={shopify.tagDrivenOrders}
              />
              <s-select name="tagCountry" label={TAG_COUNTRY_LABEL} value={shopify.tagCountry}>
                {COUNTRY_TAG_OPTIONS.map((option) => (
                  <s-option key={option.value} value={option.value}>
                    {option.label}
                  </s-option>
                ))}
              </s-select>
              <s-stack direction="inline" gap="base" alignItems="center">
                <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                  Save
                </s-button>
                <s-button
                  type="button"
                  tone="critical"
                  variant="secondary"
                  {...(busy ? { loading: true } : {})}
                  onClick={() => submit({ intent: "shopify_disable" }, { method: "post" })}
                >
                  Disable
                </s-button>
              </s-stack>
            </s-stack>
          </Form>
        </s-section>

        <s-section heading="Klaviyo">
          <s-stack direction="block" gap="base">
            <s-paragraph color="subdued">
              Every captured email and SMS consent is sent to a Klaviyo list for flows
              and campaigns. Connect with Klaviyo (OAuth) or a private API key. Keys and
              tokens are encrypted at rest and only decrypted on the server when syncing.
            </s-paragraph>

            {flash ? (
              <s-banner tone={flash.tone} heading={flash.heading}>
                <s-text>{flash.message}</s-text>
              </s-banner>
            ) : null}
            {warning ? (
              <s-banner tone="warning" heading="Klaviyo">
                <s-text>{warning}</s-text>
              </s-banner>
            ) : null}

            {connected ? (
              <s-box padding="base" background="subdued" border="base" borderRadius="base">
                <s-stack direction="block" gap="base">
                  <s-stack direction="inline" gap="base" alignItems="center">
                    <s-badge tone="success">Connected</s-badge>
                    <s-text>
                      {account?.accountName || "Klaviyo account"}
                      {account?.authType === "oauth" ? " · OAuth" : " · private API key"}
                    </s-text>
                  </s-stack>
                  <s-text>
                    Email list:{" "}
                    <strong>{account?.emailListName || account?.emailListId || "None"}</strong>
                  </s-text>
                  <s-text>
                    SMS list: <strong>{account?.smsListName || account?.smsListId || "None"}</strong>
                  </s-text>
                  {!account?.emailListId && !account?.smsListId && !editing ? (
                    <s-banner tone="info" heading="Choose lists">
                      <s-text>
                        Choose the lists to send contacts to. If you leave a list blank, no
                        consent will be given to that channel.
                      </s-text>
                    </s-banner>
                  ) : null}
                  <s-stack direction="inline" gap="base">
                    <Form method="post">
                      <input type="hidden" name="intent" value="loadLists" />
                      <s-button type="submit" variant="secondary" {...(busy ? { loading: true } : {})}>
                        {editing ? "Refresh lists" : "Edit"}
                      </s-button>
                    </Form>
                    <Form
                      method="post"
                      onSubmit={(event) => {
                        if (
                          !window.confirm(
                            "Disconnect Klaviyo? New subscribers will stop syncing until you connect again.",
                          )
                        ) {
                          event.preventDefault();
                        }
                      }}
                    >
                      <input type="hidden" name="intent" value="disconnect" />
                      <s-button type="submit" tone="critical" variant="secondary">
                        Disconnect
                      </s-button>
                    </Form>
                  </s-stack>
                </s-stack>
              </s-box>
            ) : (
              <s-stack direction="block" gap="base">
                {oauthConfigured ? (
                  <Form method="post">
                    <input type="hidden" name="intent" value="oauth_start" />
                    <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                      Connect with Klaviyo
                    </s-button>
                  </Form>
                ) : (
                  <s-paragraph color="subdued">
                    OAuth is available once a Klaviyo app client ID and secret are
                    configured for this app. You can still connect with a private API key.
                  </s-paragraph>
                )}
                {actionData?.authorizeUrl ? (
                  <s-link href={actionData.authorizeUrl} target="_top">
                    Continue to Klaviyo
                  </s-link>
                ) : null}
                <s-paragraph color="subdued">or connect with a private API key</s-paragraph>
                <Form method="post">
                  <s-stack direction="block" gap="base">
                    <input type="hidden" name="intent" value="connect_key" />
                    <s-text-field
                      name="apiKey"
                      label="Klaviyo private API key"
                    />
                    <s-paragraph color="subdued">
                      Create a private key in Klaviyo → Settings → API keys. It is
                      encrypted at rest and never shown again.
                    </s-paragraph>
                    <s-button type="submit" variant="secondary" {...(busy ? { loading: true } : {})}>
                      Connect with API key
                    </s-button>
                  </s-stack>
                </Form>
              </s-stack>
            )}

            {editing ? (
              <Form method="post">
                <s-stack direction="block" gap="base">
                  <input type="hidden" name="intent" value="saveLists" />
                  <s-paragraph color="subdued">{KLAVIYO_LIST_HELP}</s-paragraph>
                  <s-select
                    name="emailListId"
                    label="Email list"
                    value={account?.emailListId || ""}
                  >
                    <s-option value="">None</s-option>
                    {lists.map((list) => (
                      <s-option key={list.id} value={list.id}>
                        {list.name}
                      </s-option>
                    ))}
                  </s-select>
                  <s-select name="smsListId" label="SMS list" value={account?.smsListId || ""}>
                    <s-option value="">None</s-option>
                    {lists.map((list) => (
                      <s-option key={`sms-${list.id}`} value={list.id}>
                        {list.name}
                      </s-option>
                    ))}
                  </s-select>
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Save
                  </s-button>
                </s-stack>
              </Form>
            ) : null}
          </s-stack>
        </s-section>
      </s-stack>
    </s-page>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && (error.status === 401 || error.status === 302)) {
    return boundary.error(error);
  }
  const message =
    isRouteErrorResponse(error)
      ? error.statusText || "Klaviyo could not connect."
      : error instanceof Error
        ? error.message
        : "Klaviyo could not connect. Try again, or use a private API key.";
  return (
    <s-page heading="Integrations">
      <s-banner tone="critical" heading="Klaviyo could not connect">
        <s-text>{message}</s-text>
      </s-banner>
      <s-stack direction="block" gap="base">
        <s-paragraph>
          You can connect again with Klaviyo or paste a private API key.
        </s-paragraph>
        <s-button href="/app/integrations" variant="primary">
          Back to Integrations
        </s-button>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
