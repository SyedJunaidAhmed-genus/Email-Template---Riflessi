/** Query params required for embedded Shopify admin navigation. */
export const EMBED_SEARCH_PARAMS = [
  "shop",
  "host",
  "embedded",
  "locale",
  "session",
  "id_token",
  "hmac",
  "timestamp",
] as const;

export function appendEmbedSearchParams(
  path: string,
  currentSearch: string,
): string {
  if (!currentSearch) return path;

  const source = new URLSearchParams(
    currentSearch.startsWith("?") ? currentSearch.slice(1) : currentSearch,
  );
  const [pathname, existingQuery = ""] = path.split("?");
  const target = new URLSearchParams(existingQuery);

  for (const key of EMBED_SEARCH_PARAMS) {
    const value = source.get(key);
    if (value && !target.has(key)) {
      target.set(key, value);
    }
  }

  const query = target.toString();
  return query ? `${pathname}?${query}` : pathname;
}
