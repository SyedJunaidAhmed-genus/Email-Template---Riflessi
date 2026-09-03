import { authenticate } from "../shopify.server";
import { upsertShopFromSession } from "./shop.server";
import { processPendingJobs } from "./jobs.server";
import { missingAccessScopes } from "./access-scopes";

export async function requireShop(request: Request) {
  const { session, admin, billing, scopes } = await authenticate.admin(request);
  const missing = missingAccessScopes(session.scope);
  if (missing.length > 0) {
    await scopes.request(missing);
  }
  const shop = await upsertShopFromSession(session);
  void processPendingJobs(2).catch((error) => console.error("background jobs", error));
  return { session, admin, billing, shop };
}
