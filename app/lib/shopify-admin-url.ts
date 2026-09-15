/** Shopify Admin deep link back into this embedded app after an external OAuth hop. */
export function shopifyStoreHandle(shopDomain: string): string {
  return shopDomain
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\.myshopify\.com.*/i, "")
    .split("/")[0]
    .toLowerCase();
}

export function shopifyAdminAppUrl(input: {
  shopDomain: string;
  apiKey: string;
  path: string;
  search?: URLSearchParams | Record<string, string | undefined | null>;
}): string {
  const handle = shopifyStoreHandle(input.shopDomain);
  const apiKey = input.apiKey.trim();
  if (!handle || !apiKey) {
    throw new Error("Missing shop or app key for Shopify admin URL.");
  }
  const path = input.path.startsWith("/") ? input.path : `/${input.path}`;
  const url = new URL(`https://admin.shopify.com/store/${handle}/apps/${apiKey}${path}`);
  const search =
    input.search instanceof URLSearchParams
      ? input.search
      : new URLSearchParams(
          Object.entries(input.search || {}).filter(
            (entry): entry is [string, string] => Boolean(entry[1]),
          ),
        );
  search.forEach((value, key) => {
    if (value) url.searchParams.set(key, value);
  });
  return url.toString();
}

export function klaviyoOauthReturnCopy(
  klaviyo: string | null,
  reason: string | null,
): { heading: string; message: string; tone: "critical" | "success" } | null {
  if (klaviyo === "connected") {
    return {
      heading: "Klaviyo connected",
      message: "Choose the lists to send contacts to, then save.",
      tone: "success",
    };
  }
  if (klaviyo !== "error") return null;
  if (reason === "denied") {
    return {
      heading: "Klaviyo access was denied",
      message: "You can connect again when you are ready, or use a private API key.",
      tone: "critical",
    };
  }
  if (reason === "expired") {
    return {
      heading: "Klaviyo authorization expired",
      message: "The Klaviyo session timed out. Try Connect with Klaviyo again.",
      tone: "critical",
    };
  }
  return {
    heading: "Klaviyo could not connect",
    message: "Try Connect with Klaviyo again, or connect with a private API key.",
    tone: "critical",
  };
}

export function klaviyoIntegrationsReturnUrl(input: {
  shopDomain?: string;
  apiKey?: string;
  embedQuery?: string;
  klaviyo: "connected" | "error";
  reason?: string;
}): string {
  const fromEmbed = new URLSearchParams(input.embedQuery || "");
  const search = new URLSearchParams();
  const shop = input.shopDomain || fromEmbed.get("shop") || "";
  if (shop) search.set("shop", shop);
  search.set("klaviyo", input.klaviyo);
  if (input.reason) search.set("reason", input.reason);

  const apiKey = input.apiKey?.trim() || "";
  if (shop && apiKey) {
    return shopifyAdminAppUrl({
      shopDomain: shop,
      apiKey,
      path: "/app/integrations",
      search,
    });
  }
  return `/app/integrations?${search.toString()}`;
}

export function klaviyoOauthFallbackHtml(message: string): string {
  const safe = message.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Klaviyo could not connect</title>
    <style>
      body { font-family: Inter, system-ui, sans-serif; margin: 40px auto; max-width: 36rem; color: #202223; }
      a { color: #2c6ecb; }
    </style>
  </head>
  <body>
    <h1>Klaviyo could not connect</h1>
    <p>${safe}</p>
    <p>Open this app from the Shopify admin and try Connect with Klaviyo again, or use a private API key.</p>
  </body>
</html>`;
}
