import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import supabase from "../db.server";
import { getShopByDomain, markShopUninstalled, deleteShopData } from "./shop.server";
import { processPendingJobs } from "./jobs.server";

type Payload = Record<string, unknown>;

export async function handleWebhook(
  request: Request,
  handler?: (input: {
    shop: string;
    topic: string;
    payload: Payload;
    webhookId: string;
  }) => Promise<void>,
) {
  const { shop, topic, payload, webhookId, session } = await authenticate.webhook(request);

  const { data: existing } = await supabase
    .from("webhook_events")
    .select("id")
    .eq("shopify_webhook_id", webhookId)
    .maybeSingle();
  if (existing) {
    return new Response();
  }

  const shopRow = await getShopByDomain(shop);
  await supabase.from("webhook_events").insert({
    shop_id: shopRow?.id ?? null,
    shop_domain: shop,
    topic,
    shopify_webhook_id: webhookId,
    payload,
  });

  if (handler) {
    await handler({ shop, topic, payload: payload as Payload, webhookId });
  }

  if (session && shopRow) {
    const { ensureCodeCleanupJob } = await import("./shop-settings.server");
    await ensureCodeCleanupJob({
      shopId: shopRow.id,
      shopDomain: shop,
      settingsRaw: shopRow.settings,
    }).catch((error) => console.error("code cleanup schedule", error));
    const { ensureDelayOptimizeJob } = await import("./auto-delay.server");
    await ensureDelayOptimizeJob({
      shopId: shopRow.id,
      shopDomain: shop,
    }).catch((error) => console.error("auto delay schedule", error));
    void processPendingJobs(4).catch((error) => console.error("webhook job drain", error));
  }

  return new Response();
}

export function webhookAction(
  run: (input: { shop: string; topic: string; payload: Payload }) => Promise<void>,
) {
  return async ({ request }: ActionFunctionArgs) =>
    handleWebhook(request, async (input) => run(input));
}

export { markShopUninstalled, deleteShopData };
