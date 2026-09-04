import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { updateShopSettings } from "../lib/shop.server";
import {
  disconnectKlaviyo,
  getKlaviyoAccount,
  listKlaviyoLists,
  saveKlaviyoAccount,
  type KlaviyoList,
} from "../lib/klaviyo.server";
import { KLAVIYO_LIST_HELP } from "../lib/klaviyo-sync";
import { enqueueJob } from "../lib/jobs.server";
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
  const account = await getKlaviyoAccount(shop.id);
  return { account, shopify: parseShopifyTagSettings(shop.settings) };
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

  const apiKey = String(form.get("apiKey") || "").trim();
  if (!apiKey) return { error: "Paste a Klaviyo private API key." };

  try {
    const lists = await listKlaviyoLists(apiKey);
    if (intent === "loadLists") {
      return { lists, apiKey };
    }
    const emailListId = String(form.get("emailListId") || "");
    const smsListId = String(form.get("smsListId") || "");
    await saveKlaviyoAccount({
      shopId: shop.id,
      apiKey,
      emailListId,
      emailListName: lists.find((item) => item.id === emailListId)?.name,
      smsListId,
      smsListName: lists.find((item) => item.id === smsListId)?.name,
    });
    await enqueueJob({
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      type: "klaviyo_flush",
    });
    return { success: "Klaviyo connected. Pending emails will sync shortly." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not reach Klaviyo.",
    };
  }
};

export default function IntegrationsPage() {
  const { account, shopify } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>() as
    | {
        error?: string;
        success?: string;
        lists?: KlaviyoList[];
        apiKey?: string;
      }
    | undefined;
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const lists = actionData?.lists ?? [];

  return (
    <s-page heading="Integrations">
      <s-stack direction="block" gap="large">
        <s-section heading="Shopify">
          <s-stack direction="block" gap="base">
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
                <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                  Save
                </s-button>
              </s-stack>
            </Form>
            <Form method="post">
              <input type="hidden" name="intent" value="shopify_disable" />
              <s-button type="submit" tone="critical" variant="secondary">
                Disable
              </s-button>
            </Form>
          </s-stack>
        </s-section>

        <s-paragraph color="subdued">
          Every captured email and SMS consent is sent to a Klaviyo list for flows
          and campaigns. Use a private API key from Klaviyo → Settings → API keys.
        </s-paragraph>

        {actionData?.error ? (
          <s-banner tone="critical">{actionData.error}</s-banner>
        ) : null}
        {actionData?.success ? (
          <s-banner tone="success">{actionData.success}</s-banner>
        ) : null}
        {account?.lastError ? (
          <s-banner tone="warning">{account.lastError}</s-banner>
        ) : null}

        {account?.connected ? (
          <s-section heading="Connected account">
            <s-stack direction="block" gap="base">
              <s-text>
                Email list: <strong>{account.emailListName || account.emailListId || "None"}</strong>
              </s-text>
              <s-text>
                SMS list: <strong>{account.smsListName || account.smsListId || "None"}</strong>
              </s-text>
              <Form method="post">
                <input type="hidden" name="intent" value="disconnect" />
                <s-button type="submit" tone="critical" variant="secondary">
                  Disconnect
                </s-button>
              </Form>
            </s-stack>
          </s-section>
        ) : null}

        <Form method="post">
          <s-section heading="Klaviyo">
            <s-stack direction="block" gap="base">
              <input type="hidden" name="intent" value={lists.length > 0 ? "save" : "loadLists"} />
              <s-text-field
                name="apiKey"
                label="Klaviyo private API key"
                value={actionData?.apiKey ?? ""}
              />
              {lists.length > 0 ? (
                <>
                  <s-paragraph color="subdued">{KLAVIYO_LIST_HELP}</s-paragraph>
                  <s-select name="emailListId" label="Email list">
                    <s-option value="">None</s-option>
                    {lists.map((list) => (
                      <s-option key={list.id} value={list.id}>
                        {list.name}
                      </s-option>
                    ))}
                  </s-select>
                  <s-select name="smsListId" label="SMS list">
                    <s-option value="">None</s-option>
                    {lists.map((list) => (
                      <s-option key={`sms-${list.id}`} value={list.id}>
                        {list.name}
                      </s-option>
                    ))}
                  </s-select>
                </>
              ) : null}
              <s-button
                type="submit"
                variant={lists.length > 0 ? "primary" : "secondary"}
                {...(busy ? { loading: true } : {})}
              >
                {lists.length > 0 ? "Save connection" : "Load lists"}
              </s-button>
            </s-stack>
          </s-section>
        </Form>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
