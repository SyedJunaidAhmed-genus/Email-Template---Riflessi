import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

/** Resource route: validates the App Bridge session token on a Bearer fetch. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return new Response(null, { status: 204 });
};
