import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhooks.server";
import { getShopByDomain } from "../lib/shop.server";
import { attributeShopifyOrder } from "../lib/attribution.server";

export const loader = () => new Response(null, { status: 405 });

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const shopRow = await getShopByDomain(shop);
    if (!shopRow) return;
    await attributeShopifyOrder({
      shopId: shopRow.id,
      shopDomain: shop,
      timezone: shopRow.iana_timezone,
      payload: payload as Record<string, unknown>,
    });
  });
