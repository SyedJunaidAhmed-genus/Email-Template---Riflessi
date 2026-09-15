import type { ActionFunctionArgs } from "react-router";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import { getCampaign } from "../lib/campaigns.server";
import { firstVariantForCampaign, getVariant } from "../lib/variants.server";
import { captureSubscriber, mergeSubscriberExtra } from "../lib/subscribers.server";
import { getReward, issueCodeForCapture, listRewards } from "../lib/rewards.server";
import { PENDING_CODE_COPY } from "../lib/rewards";
import { isKlaviyoConnected } from "../lib/klaviyo.server";
import { enqueueJob, processPendingJobs } from "../lib/jobs.server";
import {
  CAPTURE_SHOP,
  CAPTURE_VISITOR,
  clientIp,
  proxyRateLimiter,
  shopKey,
  visitorKey,
} from "../lib/rate-limit";
import { bumpGameFacts, bumpSliceFacts, bumpStepFacts, bumpStepSliceFacts, bumpAnswerFacts, loadVariantAnswerQuestions } from "../lib/analytics.server";
import { answerPairs, parseAnswerQuestions, stepIdForQuestion } from "../lib/answers";
import { shopDate } from "../lib/dates";
import { parseShopifyTagSettings } from "../lib/shopify-tags";
import {
  captureReward,
  contentLengthTooLarge,
  parseTrackDevice,
  parseTrackVisitorType,
  readSmsConsent,
  requestCountry,
  smsConsentWithoutCheckbox,
} from "../lib/proxy-contract";
import { sliceContextFromRequest } from "../lib/report-filters";
import {
  buildConsentSnapshot,
  composeEmailConsentText,
  composeSmsConsentText,
  parseLegalSettings,
} from "../lib/compliance";
import { pickCaptureRewardId, sliceRewardIdFromDocument } from "../lib/game-reward";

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

  const requestedVariantId = typeof body.variantId === "string" ? body.variantId.trim() : "";
  let variantRow = requestedVariantId ? await getVariant(shop.id, requestedVariantId) : null;
  if (variantRow && variantRow.campaign_id !== campaign.id) variantRow = null;
  if (!variantRow) {
    variantRow = await firstVariantForCampaign(shop.id, campaign.id);
  }
  const answers =
    body.answers && typeof body.answers === "object" && !Array.isArray(body.answers)
      ? (body.answers as Record<string, unknown>)
      : {};

  const sms = readSmsConsent(body);
  const tagSettings = parseShopifyTagSettings(shop.settings);
  const legal = parseLegalSettings(shop.settings);
  const countryGeo = requestCountry(request);
  const countryStorefront =
    typeof body.storefrontCountry === "string" ? body.storefrontCountry : "";
  const slice = sliceContextFromRequest({
    country: countryGeo || countryStorefront,
    pageType: typeof body.pageType === "string" ? body.pageType : "",
    search: typeof body.search === "string" ? body.search : "",
    pageUrl: typeof body.pageUrl === "string" ? body.pageUrl : "",
  });
  const smsText = composeSmsConsentText(legal);
  const emailText = composeEmailConsentText(legal);
  const emailBoxChecked = body.emailConsent !== false;

  try {
    const klaviyoConnected = await isKlaviyoConnected(shop.id);
    const result = await captureSubscriber({
      shopId: shop.id,
      shopDomain,
      timezone: shop.iana_timezone,
      campaignId: campaign.id,
      variantId: variantRow?.id ?? null,
      answers,
      email: typeof body.email === "string" ? body.email : null,
      phone: typeof body.phone === "string" ? body.phone : null,
      emailConsent: emailBoxChecked,
      smsConsent: sms.claimed && sms.checkboxChecked,
      pageUrl: typeof body.pageUrl === "string" ? body.pageUrl : null,
      referrer: typeof body.referrer === "string" ? body.referrer : null,
      userAgent: request.headers.get("user-agent"),
      extra: {
        ...(typeof body.extra === "object" && body.extra
          ? (body.extra as Record<string, unknown>)
          : {}),
        ...(variantRow ? { variantId: variantRow.id } : {}),
        ...(Object.keys(answers).length ? { answers } : {}),
        ...(countryGeo ? { countryGeo } : {}),
        ...(countryStorefront ? { countryStorefront } : {}),
        countryCode: slice.country,
        pageType: slice.pageType,
        device: parseTrackDevice(body.device),
        visitorType: parseTrackVisitorType(body.visitorType),
        utm: {
          utm_source: slice.utmSource,
          utm_medium: slice.utmMedium,
          utm_campaign: slice.utmCampaign,
        },
      },
      klaviyoConnected,
      shopifyTag: tagSettings.tagCustomers,
      consentEvent: buildConsentSnapshot({
        ip: ip || null,
        userAgent: request.headers.get("user-agent"),
        smsChecked: sms.claimed && sms.checkboxChecked,
        smsText,
        emailChecked: emailBoxChecked,
        emailText,
      }),
    });
    if (vid) {
      const { resolveShownDelay } = await import("../lib/auto-delay");
      const { parseShopExtraSettings } = await import("../lib/shop-settings");
      const { bumpDelayFacts } = await import("../lib/analytics.server");
      const reportDate = shopDate(new Date(), shop.iana_timezone) ?? new Date().toISOString().slice(0, 10);
      await bumpDelayFacts({
        shopId: shop.id,
        delaySeconds: resolveShownDelay(vid, parseShopExtraSettings(shop.settings).autoDelaySeconds),
        reportDate,
        submits: 1,
      });
    }

    if (variantRow) {
      const reportDate = shopDate(new Date(), shop.iana_timezone) ?? new Date().toISOString().slice(0, 10);
      const device = parseTrackDevice(body.device);
      const visitorType = parseTrackVisitorType(body.visitorType);
      await bumpGameFacts({
        shopId: shop.id,
        campaignId: campaign.id,
        variantId: variantRow.id,
        reportDate,
        device,
        visitorType,
        submits: 1,
        emails: result.subscriber.email ? 1 : 0,
      });
      await bumpSliceFacts({
        shopId: shop.id,
        campaignId: campaign.id,
        variantId: variantRow.id,
        reportDate,
        device,
        visitorType,
        country: slice.country,
        utmSource: slice.utmSource,
        utmMedium: slice.utmMedium,
        utmCampaign: slice.utmCampaign,
        pageType: slice.pageType,
        submits: 1,
        emails: result.subscriber.email ? 1 : 0,
        sms: result.subscriber.phone ? 1 : 0,
      });
      const stepId = typeof body.stepId === "string" ? body.stepId.trim() : "";
      if (stepId) {
        const stepDelta = {
          shopId: shop.id,
          variantId: variantRow.id,
          stepId,
          reportDate,
          device,
          visitorType,
          advances: 1,
        };
        await bumpStepFacts(stepDelta);
        await bumpStepSliceFacts({
          ...stepDelta,
          country: slice.country,
          utmSource: slice.utmSource,
          utmMedium: slice.utmMedium,
          utmCampaign: slice.utmCampaign,
          pageType: slice.pageType,
        });
      }
      const questions = parseAnswerQuestions(await loadVariantAnswerQuestions(shop.id, variantRow.id));
      for (const pair of answerPairs(answers)) {
        await bumpAnswerFacts({
          shopId: shop.id,
          variantId: variantRow.id,
          stepId: stepIdForQuestion(questions, pair.questionKey),
          answerKey: pair.value,
          reportDate,
          questionKey: pair.questionKey,
          submits: 1,
          device,
          visitorType,
          country: slice.country,
          utmSource: slice.utmSource,
          utmMedium: slice.utmMedium,
          utmCampaign: slice.utmCampaign,
          pageType: slice.pageType,
        });
      }
    }

    if (result.created && tagSettings.tagCustomers) {
      await enqueueJob({
        shopId: shop.id,
        shopDomain,
        type: "shopify_tag",
        payload: { subscriberId: result.subscriber.id },
      }).catch((error) => console.error("enqueue shopify_tag", error));
    }

    void processPendingJobs(2).catch((error) => console.error("capture drain", error));

    let code: string | null = campaign.config.discountCode || null;
    let pendingCode = false;
    const outcomeKey = typeof answers.game_result === "string" ? answers.game_result : "";
    const sliceRef = variantRow
      ? sliceRewardIdFromDocument(variantRow.document, outcomeKey)
      : "";
    if (sliceRef || campaign.config.rewardId) {
      try {
        const catalog = await listRewards(shop.id);
        const rewardId = pickCaptureRewardId(catalog, sliceRef, campaign.config.rewardId || "");
        const reward =
          (rewardId ? catalog.find((row) => row.id === rewardId) : null) ||
          (rewardId ? await getReward(shop.id, rewardId) : null);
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
            variantId: variantRow?.id ?? null,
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
      ...(variantRow ? { variantId: variantRow.id } : {}),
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
