import type { LoaderFunctionArgs } from "react-router";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import { listPublishedCampaigns } from "../lib/campaigns.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const { shop } = await authenticateStorefrontProxy(request);
  if (!shop.billing_plan_name) {
    return Response.json({ campaigns: [] }, { headers: jsonHeaders });
  }

  const campaigns = await listPublishedCampaigns(shop.id);
  return Response.json(
    {
      campaigns: campaigns.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        config: campaign.config,
      })),
      timezone: shop.iana_timezone,
    },
    { headers: jsonHeaders },
  );
};
