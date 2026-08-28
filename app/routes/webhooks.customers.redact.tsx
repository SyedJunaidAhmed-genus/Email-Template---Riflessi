import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhooks.server";
import { getShopByDomain } from "../lib/shop.server";
import { redactSubscriberByEmail } from "../lib/subscribers.server";

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const shopRow = await getShopByDomain(shop);
    if (!shopRow) return;
    const email =
      (payload as { customer?: { email?: string } }).customer?.email ||
      (payload as { email?: string }).email;
    if (email) {
      await redactSubscriberByEmail(shopRow.id, email);
    }
  });
