import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhooks.server";
import { getShopByDomain } from "../lib/shop.server";
import { redactCustomerByPayload } from "../lib/gdpr.server";

export const loader = () => new Response(null, { status: 405 });

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const shopRow = await getShopByDomain(shop);
    if (!shopRow) return;
    await redactCustomerByPayload(shopRow.id, payload as Record<string, unknown>);
  });
