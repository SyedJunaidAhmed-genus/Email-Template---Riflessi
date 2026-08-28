import type { ActionFunctionArgs } from "react-router";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import { getCampaign } from "../lib/campaigns.server";
import { bumpFacts } from "../lib/analytics.server";
import { shopDate } from "../lib/dates";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await authenticateStorefrontProxy(request);
  if (!shop.billing_plan_name) {
    return Response.json({ ok: true }, { headers: jsonHeaders });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers: jsonHeaders });
  }

  const campaignId = String(body.campaignId || "");
  const event = String(body.event || "");
  const campaign = campaignId ? await getCampaign(shop.id, campaignId) : null;
  if (!campaign) {
    return Response.json({ ok: true }, { headers: jsonHeaders });
  }

  const reportDate = shopDate(new Date(), shop.iana_timezone) ?? new Date().toISOString().slice(0, 10);
  await bumpFacts({
    shopId: shop.id,
    campaignId: campaign.id,
    reportDate,
    impressions: event === "impression" ? 1 : 0,
    uniqueVisitors: event === "unique" ? 1 : 0,
    formOpens: event === "open" ? 1 : 0,
    closes: event === "close" ? 1 : 0,
  });

  return Response.json({ ok: true }, { headers: jsonHeaders });
};

export const loader = () => new Response(null, { status: 405 });
