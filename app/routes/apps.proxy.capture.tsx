import type { ActionFunctionArgs } from "react-router";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import { getCampaign } from "../lib/campaigns.server";
import { captureSubscriber } from "../lib/subscribers.server";
import { isKlaviyoConnected } from "../lib/klaviyo.server";
import { processPendingJobs } from "../lib/jobs.server";
import {
  CAPTURE_SHOP,
  CAPTURE_VISITOR,
  clientIp,
  proxyRateLimiter,
  shopKey,
  visitorKey,
} from "../lib/rate-limit";
import {
  captureReward,
  contentLengthTooLarge,
  readSmsConsent,
  smsConsentWithoutCheckbox,
} from "../lib/proxy-contract";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, shopDomain } = await authenticateStorefrontProxy(request);
  if (!shop.billing_plan_name) {
    return Response.json({ error: "Inactive" }, { status: 402, headers: jsonHeaders });
  }
  if (contentLengthTooLarge(request)) {
    return Response.json({ error: "Try again" }, { status: 413, headers: jsonHeaders });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers: jsonHeaders });
  }

  const vid = typeof body.vid === "string" ? body.vid : undefined;
  const ip = clientIp(request);
  const allowed = proxyRateLimiter.allowAll([
    {
      key: shopKey(shop.id, "capture"),
      max: CAPTURE_SHOP.max,
      windowMs: CAPTURE_SHOP.windowMs,
    },
    {
      key: visitorKey(shop.id, "capture", vid, ip),
      max: CAPTURE_VISITOR.max,
      windowMs: CAPTURE_VISITOR.windowMs,
    },
  ]);
  if (!allowed) {
    return Response.json({ error: "Try again" }, { status: 429, headers: jsonHeaders });
  }

  if (smsConsentWithoutCheckbox(body)) {
    return Response.json({ error: "SMS consent requires the checkbox" }, { status: 400, headers: jsonHeaders });
  }

  const campaignId = String(body.campaignId || "");
  const campaign = campaignId ? await getCampaign(shop.id, campaignId) : null;
  if (!campaign || campaign.status !== "published") {
    return Response.json({ error: "Campaign not found" }, { status: 404, headers: jsonHeaders });
  }

  const variantId = typeof body.variantId === "string" ? body.variantId : "";
  if (variantId && variantId !== campaign.id) {
    return Response.json({ error: "Campaign not found" }, { status: 404, headers: jsonHeaders });
  }

  const sms = readSmsConsent(body);

  try {
    const klaviyoConnected = await isKlaviyoConnected(shop.id);
    const result = await captureSubscriber({
      shopId: shop.id,
      shopDomain,
      timezone: shop.iana_timezone,
      campaignId: campaign.id,
      email: typeof body.email === "string" ? body.email : null,
      phone: typeof body.phone === "string" ? body.phone : null,
      emailConsent: body.emailConsent !== false,
      smsConsent: sms.claimed && sms.checkboxChecked,
      pageUrl: typeof body.pageUrl === "string" ? body.pageUrl : null,
      referrer: typeof body.referrer === "string" ? body.referrer : null,
      userAgent: request.headers.get("user-agent"),
      extra: {
        ...(typeof body.extra === "object" && body.extra
          ? (body.extra as Record<string, unknown>)
          : {}),
        ...(typeof body.variantId === "string" && body.variantId
          ? { variantId: body.variantId }
          : {}),
      },
      klaviyoConnected,
    });

    void processPendingJobs(2).catch((error) => console.error("capture drain", error));

    return Response.json(
      {
        ok: true,
        created: result.created,
        discountCode: campaign.config.discountCode || null,
        successMessage: campaign.config.successMessage,
        reward: captureReward({
          shopDomain,
          code: campaign.config.discountCode || null,
        }),
        nextStepId: null,
      },
      { headers: jsonHeaders },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not save" },
      { status: 400, headers: jsonHeaders },
    );
  }
};

export const loader = () => new Response(null, { status: 405 });
