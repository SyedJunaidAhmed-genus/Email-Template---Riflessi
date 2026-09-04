import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";
import { APP_NAME } from "../../constants/branding";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>{APP_NAME}</h1>
        <p className={styles.text}>
          Email and SMS popups for Shopify. Capture subscribers on your storefront
          and send every signup to Klaviyo.
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" />
              <span>e.g: my-shop-domain.myshopify.com</span>
            </label>
            <button className={styles.button} type="submit">
              Log in
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Works for every merchant.</strong> Install from Shopify admin.
            No pasted Admin API tokens.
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
