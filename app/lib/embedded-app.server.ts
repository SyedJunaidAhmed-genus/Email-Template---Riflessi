import { redirect } from "react-router";
import { EMBED_SEARCH_PARAMS } from "./embedded-app.shared";

/**
 * Same-origin redirect that keeps Shopify embed params (host, shop, etc.).
 * Without these, authenticate.admin() sends merchants to /auth/login.
 */
export function embeddedRedirect(request: Request, to: string): never {
  const requestUrl = new URL(request.url);
  const target = new URL(to, requestUrl.origin);

  for (const key of EMBED_SEARCH_PARAMS) {
    const value = requestUrl.searchParams.get(key);
    if (value && !target.searchParams.has(key)) {
      target.searchParams.set(key, value);
    }
  }

  throw redirect(`${target.pathname}${target.search}${target.hash}`);
}
