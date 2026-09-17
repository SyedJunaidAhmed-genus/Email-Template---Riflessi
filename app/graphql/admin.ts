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

export const SHOP_POLICIES_QUERY = `#graphql
  query EmailPopupShopPolicies {
    shop {
      name
      shopPolicies {
        type
        url
      }
    }
  }
`;

export const THEMES_QUERY = `#graphql
  query EmailPopupThemes {
    themes(first: 50) {
      nodes {
        id
        name
        role
      }
    }
  }
`;
