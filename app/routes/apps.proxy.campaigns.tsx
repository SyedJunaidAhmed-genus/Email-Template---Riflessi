import type { LoaderFunctionArgs } from "react-router";
import { getCampaignsEligibility } from "../lib/delivery.server";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import {
  CAMPAIGNS_VISITOR,
  clientIp,
  proxyRateLimiter,
  visitorKey,
} from "../lib/rate-limit";
import { requestCountry } from "../lib/proxy-contract";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const { shop } = await authenticateStorefrontProxy(request);
  const url = new URL(request.url);
  const vid = url.searchParams.get("vid") || undefined;
  const allowed = proxyRateLimiter.allow(
    visitorKey(shop.id, "campaigns", vid, clientIp(request)),
    CAMPAIGNS_VISITOR.max,
    CAMPAIGNS_VISITOR.windowMs,
  );
  if (!allowed) {
    return new Response(null, { status: 429, headers: jsonHeaders });
  }
  const payload = await getCampaignsEligibility(shop, { country: requestCountry(request) });
  return Response.json(payload, { headers: jsonHeaders });
};
