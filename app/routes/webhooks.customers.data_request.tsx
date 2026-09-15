import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhooks.server";
import { getShopByDomain } from "../lib/shop.server";
import { assembleCustomerData, persistDataRequest } from "../lib/gdpr.server";
import { emptyGdprPackage, parseGdprCustomer } from "../lib/gdpr";

export const loader = () => new Response(null, { status: 405 });

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const shopRow = await getShopByDomain(shop);
    const body = payload as Record<string, unknown>;
    const assembled = shopRow
      ? await assembleCustomerData(shopRow.id, body)
      : emptyGdprPackage(parseGdprCustomer(body));
    await persistDataRequest({
      shopId: shopRow?.id ?? null,
      shopDomain: shop,
      payload: body,
      assembled,
    });
  });
