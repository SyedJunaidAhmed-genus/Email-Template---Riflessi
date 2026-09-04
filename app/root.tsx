import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLoaderData } from "react-router";

import {
  APP_BRIDGE_CDN_URL,
  SHOPIFY_API_KEY_META_NAME,
} from "./lib/app-bridge-document";

export const loader = async () => {
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        {apiKey ? <meta name={SHOPIFY_API_KEY_META_NAME} content={apiKey} /> : null}
        {apiKey ? <script src={APP_BRIDGE_CDN_URL} /> : null}
        <link rel="preconnect" href="https://cdn.shopify.com/" />
        <link
          rel="stylesheet"
          href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css"
        />
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
