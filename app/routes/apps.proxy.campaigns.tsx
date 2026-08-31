import type { LoaderFunctionArgs } from "react-router";
import { getCampaignsEligibility } from "../lib/delivery.server";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const { shop } = await authenticateStorefrontProxy(request);
  const payload = await getCampaignsEligibility(shop);
  return Response.json(payload, { headers: jsonHeaders });
};
