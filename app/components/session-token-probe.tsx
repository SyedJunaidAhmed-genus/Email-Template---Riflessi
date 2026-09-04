import { useEffect } from "react";

type ShopifyIdToken = {
  idToken?: () => Promise<string>;
};

/**
 * Sends one same-origin request with Authorization: Bearer <session token>.
 * Shopify's embedded-app auto-check looks for this header, not only
 * authenticate.admin() on the document load.
 */
export function SessionTokenProbe() {
  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        const shopify = (window as Window & { shopify?: ShopifyIdToken }).shopify;
        const token = await shopify?.idToken?.();
        if (cancelled || !token) return;
        await fetch("/session-check", {
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Outside the admin iframe App Bridge is not available.
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
