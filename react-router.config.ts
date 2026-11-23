import type { Config } from "@react-router/dev/config";

function appHostFromEnv(): string | undefined {
  const raw = process.env.SHOPIFY_APP_URL;
  if (!raw) return undefined;
  try {
    return new URL(raw).host;
  } catch {
    return undefined;
  }
}

export default {
  ssr: true,
  // React Router 7.18+ rejects POSTs when Origin !== request.url origin.
  // The host terminates TLS (https Origin vs http request.url) and Shopify Admin
  // may submit from admin.shopify.com into the embedded iframe.
  allowedActionOrigins: [
    "email-popups-shopify-app.vercel.app",
    "admin.shopify.com",
    "*.myshopify.com",
    "*.trycloudflare.com",
    appHostFromEnv(),
  ].filter((host): host is string => Boolean(host)),
} satisfies Config;
