/** Must match `handle` in extensions/popup-embed/shopify.extension.toml */
export const THEME_APP_EMBED_HANDLE = "popup-embed";

export function themeAppEmbedDeepLinkUrl(
  shopDomain: string,
  apiKey: string,
): string {
  const shopHandle = shopDomain.replace(/\.myshopify\.com$/i, "");
  const activateAppId = `${apiKey}/${THEME_APP_EMBED_HANDLE}`;
  return `https://admin.shopify.com/store/${shopHandle}/themes/current/editor?context=apps&activateAppId=${activateAppId}`;
}
