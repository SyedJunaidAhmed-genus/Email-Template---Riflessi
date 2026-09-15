import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { EMBED_SEARCH_PARAMS } from "../lib/embedded-app.shared";
import { enqueueJob } from "../lib/jobs.server";
import {
  completeKlaviyoOAuth,
  KlaviyoOAuthCallbackError,
} from "../lib/klaviyo.server";

function integrationsPath(input: {
  shopDomain?: string;
  embedQuery?: string;
  klaviyo: "connected" | "error";
  reason?: string;
}): string {
  const target = new URL("/app/integrations", "https://unused.invalid");
  const embed = new URLSearchParams(input.embedQuery || "");
  for (const key of EMBED_SEARCH_PARAMS) {
    const value = embed.get(key);
    if (value) target.searchParams.set(key, value);
  }
  if (input.shopDomain && !target.searchParams.has("shop")) {
    target.searchParams.set("shop", input.shopDomain);
  }
  target.searchParams.set("klaviyo", input.klaviyo);
  if (input.reason) target.searchParams.set("reason", input.reason);
  return `${target.pathname}${target.search}`;
}

function reasonFromMessage(message: string): string {
  if (/denied/i.test(message)) return "denied";
  if (/expired/i.test(message)) return "expired";
  return "failed";
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  try {
    const result = await completeKlaviyoOAuth({
      code: url.searchParams.get("code"),
      state: url.searchParams.get("state"),
      error: url.searchParams.get("error"),
    });
    await enqueueJob({
      shopId: result.shopId,
      shopDomain: result.shopDomain,
      type: "klaviyo_flush",
    });
    throw redirect(
      integrationsPath({
        shopDomain: result.shopDomain,
        embedQuery: result.embedQuery,
        klaviyo: "connected",
      }),
    );
  } catch (error) {
    if (error instanceof Response) throw error;
    const oauthError = error instanceof KlaviyoOAuthCallbackError ? error : null;
    throw redirect(
      integrationsPath({
        shopDomain: oauthError?.shopDomain,
        embedQuery: oauthError?.embedQuery,
        klaviyo: "error",
        reason: reasonFromMessage(
          error instanceof Error ? error.message : "Klaviyo authorization failed.",
        ),
      }),
    );
  }
};
