import type { ActionFunctionArgs } from "react-router";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import {
  ERROR_VISITOR,
  clientIp,
  proxyRateLimiter,
  visitorKey,
} from "../lib/rate-limit";
import { contentLengthTooLarge } from "../lib/proxy-contract";

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    const { shop } = await authenticateStorefrontProxy(request);
    if (contentLengthTooLarge(request)) {
      return new Response(null, { status: 204, headers: jsonHeaders });
    }
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return new Response(null, { status: 204, headers: jsonHeaders });
    }
    const vid = typeof body.vid === "string" ? body.vid : undefined;
    proxyRateLimiter.allow(
      visitorKey(shop.id, "error", vid, clientIp(request)),
      ERROR_VISITOR.max,
      ERROR_VISITOR.windowMs,
    );
  } catch {
    /* still 204 */
  }
  return new Response(null, { status: 204, headers: jsonHeaders });
};

export const loader = () => new Response(null, { status: 405 });
