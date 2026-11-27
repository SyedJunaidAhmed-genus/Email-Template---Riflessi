/** SPEC 14.1 / 0.6 — required Admin API scopes. */

export const REQUIRED_SCOPES = [
  "read_themes",
  "write_discounts",
  "read_discounts",
  "write_customers",
  "read_customers",
  "read_orders",
  "read_products",
  "write_app_proxy",
] as const;

export type RequiredScope = (typeof REQUIRED_SCOPES)[number];

export const REQUIRED_SCOPES_CSV = REQUIRED_SCOPES.join(",");

export function grantedScopeSet(scope: string | null | undefined): Set<string> {
  return new Set(
    String(scope || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

export function missingAccessScopes(granted: string | null | undefined): string[] {
  const have = grantedScopeSet(granted);
  return REQUIRED_SCOPES.filter((scope) => !have.has(scope));
}
