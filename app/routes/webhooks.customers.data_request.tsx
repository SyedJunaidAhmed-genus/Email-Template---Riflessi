import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhooks.server";
import supabase from "../db.server";
import { getShopByDomain } from "../lib/shop.server";
import { exportSubscriberByEmail } from "../lib/subscribers.server";

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const shopRow = await getShopByDomain(shop);
    await supabase.from("gdpr_requests").insert({
      shop_id: shopRow?.id ?? null,
      shop_domain: shop,
      topic: "customers/data_request",
      payload,
    });
    if (!shopRow) return;
    const email =
      (payload as { customer?: { email?: string } }).customer?.email ||
      (payload as { email?: string }).email;
    if (email) {
      await exportSubscriberByEmail(shopRow.id, email);
    }
  });
