import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";

import { APP_NAME } from "../../constants/branding";
import { login } from "../../shopify.server";
import styles from "../_index/styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  // Shopify admin / App Store send the shop. Continue that flow; never collect
  // a shop domain from the merchant on this page (requirement 2.3.1).
  if (url.searchParams.get("shop")) {
    await login(request);
  }

  return { appName: APP_NAME };
};

export default function Auth() {
  const { appName } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>{appName}</h1>
        <p className={styles.text}>
          Install this app from the Shopify App Store or from Apps in your
          Shopify admin. Installation always starts on Shopify, not from this
          page.
        </p>
      </div>
    </div>
  );
}
