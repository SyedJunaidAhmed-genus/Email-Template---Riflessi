export const SHOP_QUERY = `#graphql
  query EmailPopupShop {
    shop {
      id
      name
      email
      myshopifyDomain
      currencyCode
      ianaTimezone
      plan { displayName }
    }
  }
`;
