import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { enqueueJob } from "../lib/jobs.server";
import {
  completeKlaviyoOAuth,
  KlaviyoOAuthCallbackError,
} from "../lib/klaviyo.server";
import {
  klaviyoIntegrationsReturnUrl,
  klaviyoOauthFallbackHtml,
} from "../lib/shopify-admin-url";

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
      klaviyoIntegrationsReturnUrl({
        shopDomain: result.shopDomain,
        apiKey: process.env.SHOPIFY_API_KEY,
        embedQuery: result.embedQuery,
        klaviyo: "connected",
      }),
    );
  } catch (error) {
    if (error instanceof Response) throw error;
    const oauthError = error instanceof KlaviyoOAuthCallbackError ? error : null;
    const message =
      error instanceof Error ? error.message : "Klaviyo authorization failed.";
    const target = klaviyoIntegrationsReturnUrl({
      shopDomain: oauthError?.shopDomain,
      apiKey: process.env.SHOPIFY_API_KEY,
      embedQuery: oauthError?.embedQuery,
      klaviyo: "error",
      reason: reasonFromMessage(message),
    });
    if (target.startsWith("https://admin.shopify.com/")) {
      throw redirect(target);
    }
    return new Response(klaviyoOauthFallbackHtml(message), {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
};
