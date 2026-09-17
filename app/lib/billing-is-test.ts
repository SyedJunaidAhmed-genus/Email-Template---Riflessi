/** Test charges are allowed only on Partner development stores. Fail closed. */
export function isShopifyTestCharge(input: {
  partnerDevelopment?: unknown;
  queryFailed?: boolean;
}): boolean {
  if (input.queryFailed) return false;
  return input.partnerDevelopment === true;
}
