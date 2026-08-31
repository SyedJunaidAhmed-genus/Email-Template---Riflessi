import type { ActionFunctionArgs } from "react-router";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import { getCampaign } from "../lib/campaigns.server";
import { captureSubscriber, mergeSubscriberExtra } from "../lib/subscribers.server";
import { getReward, issueCodeForCapture } from "../lib/rewards.server";
import { PENDING_CODE_COPY } from "../lib/rewards";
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
        ...(typeof body.answers === "object" && body.answers
          ? { answers: body.answers }
          : {}),
      },
      klaviyoConnected,
    });

    void processPendingJobs(2).catch((error) => console.error("capture drain", error));

    let code: string | null = campaign.config.discountCode || null;
    let pendingCode = false;
    if (campaign.config.rewardId) {
      try {
        const reward = await getReward(shop.id, campaign.config.rewardId);
        if (reward) {
          const { unauthenticated } = await import("../shopify.server");
          let admin = null;
          try {
            ({ admin } = await unauthenticated.admin(shopDomain));
          } catch {
            admin = null;
          }
          const issued = await issueCodeForCapture({
            shopId: shop.id,
            shopDomain,
            currency: shop.currency_code || "USD",
            campaignId: campaign.id,
            subscriberId: result.subscriber.id,
            reward,
            admin,
          });
          code = issued.code;
          pendingCode = issued.pendingCode;
        }
      } catch {
        code = null;
        pendingCode = true;
      }
    }

    await mergeSubscriberExtra(result.subscriber.id, {
      ...(code ? { rewardCode: code } : {}),
    }).catch(() => undefined);

    return Response.json(
      {
        ok: true,
        created: result.created,
        discountCode: code,
        pendingCode,
        successMessage: pendingCode ? PENDING_CODE_COPY : campaign.config.successMessage,
        reward: captureReward({
          shopDomain,
          code,
          pendingCode,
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
