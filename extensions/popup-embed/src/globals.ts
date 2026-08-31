export type EmbedPageCtx = {
  pageType?: string;
  template?: string;
  productId?: number | null;
  collectionId?: number | null;
  customerId?: number | string | null;
  cartTotal?: number;
  currency?: string;
  locale?: string;
  country?: string;
};

export type WindowGlobals = {
  __EMAIL_POPUP_SHOP__?: string;
  __EMAIL_POPUP_PROXY__?: string;
  __EMAIL_POPUP_TZ__?: string;
  __EMAIL_POPUP_APP_SRC__?: string;
  __EMAIL_POPUP_BUILD__?: string;
  __EMAIL_POPUP_BOOTED__?: boolean;
  __EMAIL_POPUP_CTX__?: EmbedPageCtx;
  Shopify?: { designMode?: boolean; customer?: unknown };
};

export const STATE_KEY = "__ep_state";
