import { authenticate } from "../shopify.server";
import { upsertShopFromSession } from "./shop.server";
import { processPendingJobs } from "./jobs.server";

export async function requireShop(request: Request) {
  const { session, admin, billing } = await authenticate.admin(request);
  const shop = await upsertShopFromSession(session);
  void processPendingJobs(2).catch((error) => console.error("background jobs", error));
  return { session, admin, billing, shop };
}
