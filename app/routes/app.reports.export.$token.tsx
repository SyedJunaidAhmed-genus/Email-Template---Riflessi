import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { csvAttachmentHeaders, loadShopExport } from "../lib/report-export.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const token = String(params.token || "");
  const file = token ? await loadShopExport(shop.id, token) : null;
  if (!file) {
    return new Response("Export is not ready.", { status: 404 });
  }
  return new Response(file.csv, { headers: csvAttachmentHeaders(file.filename) });
};

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
