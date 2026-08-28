import { authenticate } from "../shopify.server";
import { getShopByDomain } from "./shop.server";
import type { ShopRecord } from "./types";

export async function authenticateStorefrontProxy(request: Request): Promise<{
  shopDomain: string;
  shop: ShopRecord;
}> {
  await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shopDomain = url.searchParams.get("shop") || "";
  if (!shopDomain.endsWith(".myshopify.com")) {
    throw new Response("Missing shop", { status: 400 });
  }
  const shop = await getShopByDomain(shopDomain);
  if (!shop || shop.bootstrap_status === "error") {
    throw new Response("Shop not found", { status: 404 });
  }
  if (shop.billing_plan_name == null && process.env.NODE_ENV === "production") {
    // Storefront still 200s empty campaigns when unpaid so the embed stays quiet.
  }
  return { shopDomain, shop };
}

export const jsonHeaders = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
