import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import supabase from "../db.server";
import { getShopByDomain, markShopUninstalled, deleteShopData } from "./shop.server";
import {
  isHardWebhookAuthFailure,
  recoverWebhookContext,
} from "./webhooks";

type Payload = Record<string, unknown>;

type WebhookAuth = {
  shop: string;
  topic: string;
  payload: Payload;
  webhookId: string;
};

export async function handleWebhook(
  request: Request,
  handler?: (input: {
    shop: string;
    topic: string;
    payload: Payload;
    webhookId: string;
  }) => Promise<void>,
) {
  const { shop, topic, payload, webhookId } = await authenticateWebhookRequest(request);

  try {
    if (await webhookAlreadyProcessed(webhookId)) {
      return new Response();
    }

    const shopRow = await loadShopSafe(shop);
    await recordWebhookEvent({
      shopId: shopRow?.id ?? null,
      shopDomain: shop,
      topic,
      webhookId,
      payload,
    });

    if (await webhookAlreadyProcessed(webhookId)) {
      return new Response();
    }

    if (handler) {
      await handler({ shop, topic, payload: payload as Payload, webhookId });
    }

    await markWebhookProcessed(webhookId);
  } catch (error) {
    console.error("webhook handler failed", topic, shop, error);
  }

  return new Response();
}

async function authenticateWebhookRequest(request: Request): Promise<WebhookAuth> {
  const clone = request.clone();
  try {
    const result = await authenticate.webhook(request);
    return {
      shop: result.shop,
      topic: result.topic,
      payload: result.payload as Payload,
      webhookId: result.webhookId,
    };
  } catch (error) {
    if (isHardWebhookAuthFailure(error)) throw error;
    const recovered = await recoverVerifiedWebhook(clone);
    if (!recovered) {
      console.error("webhook authenticate failed", error);
      if (error instanceof Response) throw error;
      throw new Response(undefined, { status: 401, statusText: "Unauthorized" });
    }
    console.error(
      "webhook session unavailable after valid HMAC; continuing without session",
      recovered.topic,
      recovered.shop,
      error,
    );
    return recovered;
  }
}

async function recoverVerifiedWebhook(request: Request) {
  const rawBody = await request.text();
  return recoverWebhookContext({
    rawBody,
    hmacHeader:
      request.headers.get("x-shopify-hmac-sha256") ||
      request.headers.get("shopify-hmac-sha256"),
    shop: request.headers.get("x-shopify-shop-domain"),
    topic: request.headers.get("x-shopify-topic"),
    webhookId: request.headers.get("x-shopify-webhook-id"),
    secret: process.env.SHOPIFY_API_SECRET || "",
  });
}

async function loadShopSafe(shopDomain: string) {
  try {
    return await getShopByDomain(shopDomain);
  } catch (error) {
    console.error("webhook shop lookup", shopDomain, error);
    return null;
  }
}

async function webhookAlreadyProcessed(webhookId: string): Promise<boolean> {
  const { data } = await supabase
    .from("webhook_events")
    .select("processed_at")
    .eq("shopify_webhook_id", webhookId)
    .maybeSingle();
  return Boolean(data?.processed_at);
}

async function recordWebhookEvent(input: {
  shopId: string | null;
  shopDomain: string;
  topic: string;
  webhookId: string;
  payload: Payload;
}) {
  const { error } = await supabase.from("webhook_events").insert({
    shop_id: input.shopId,
    shop_domain: input.shopDomain,
    topic: input.topic,
    shopify_webhook_id: input.webhookId,
    payload: input.payload,
  });
  if (error && !isUniqueViolation(error)) {
    console.error("webhook_events insert", error);
  }
}

async function markWebhookProcessed(webhookId: string) {
  const { error } = await supabase
    .from("webhook_events")
    .update({ processed_at: new Date().toISOString() })
    .eq("shopify_webhook_id", webhookId)
    .is("processed_at", null);
  if (error) console.error("webhook_events processed", error);
}

function isUniqueViolation(error: { code?: string; message?: string }) {
  return error.code === "23505" || /duplicate|unique/i.test(error.message ?? "");
}

export function webhookAction(
  run: (input: { shop: string; topic: string; payload: Payload }) => Promise<void>,
) {
  return async ({ request }: ActionFunctionArgs) =>
    handleWebhook(request, async (input) => run(input));
}

export { markShopUninstalled, deleteShopData };
