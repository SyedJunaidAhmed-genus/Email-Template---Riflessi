/** Must match `handle` in extensions/popup-embed/shopify.extension.toml */
export const THEME_APP_EMBED_HANDLE = "popup-embed";

export function parseThemeNumericId(gidOrId: string): string {
  const match = String(gidOrId).trim().match(/(\d+)\s*$/);
  return match?.[1] ?? "";
}

export function themeAppEmbedDeepLinkUrl(
  shopDomain: string,
  apiKey: string,
  themeId?: string | null,
): string {
  const shopHandle = shopDomain
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\.myshopify\.com.*/i, "")
    .split("/")[0]
    .toLowerCase();
  const activateAppId = `${apiKey}/${THEME_APP_EMBED_HANDLE}`;
  const themePath = parseThemeNumericId(themeId || "") || "current";
  return `https://admin.shopify.com/store/${shopHandle}/themes/${themePath}/editor?context=apps&activateAppId=${activateAppId}`;
}
