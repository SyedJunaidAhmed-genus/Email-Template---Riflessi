import type { LoaderFunctionArgs } from "react-router";
import { redirect, useLoaderData } from "react-router";

import { APP_NAME } from "../../constants/branding";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { appName: APP_NAME };
};

export default function App() {
  const { appName } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>{appName}</h1>
        <p className={styles.text}>
          Email and SMS popups for Shopify. Capture subscribers on your storefront
          and send every signup to Klaviyo.
        </p>
        <ul className={styles.list}>
          <li>
            <strong>Works for every merchant.</strong> Install from the Shopify
            App Store or from Apps in your Shopify admin. No pasted Admin API
            tokens.
          </li>
          <li>
            <strong>Templates on the storefront.</strong> Publish a popup; visitors
            see it and can join your list.
          </li>
          <li>
            <strong>Klaviyo-ready.</strong> Every captured email is queued and
            synced for marketing flows.
          </li>
        </ul>
        <p className={styles.text}>
          <a href="/privacy-policy">Privacy policy</a>
          {" · "}
          <a href="/support">Support</a>
        </p>
      </div>
    </div>
  );
}
