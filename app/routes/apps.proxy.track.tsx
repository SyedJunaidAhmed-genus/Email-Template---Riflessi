import type { ActionFunctionArgs } from "react-router";
import { authenticateStorefrontProxy, jsonHeaders } from "../lib/proxy.server";
import { getCampaign } from "../lib/campaigns.server";
import { bumpFacts, bumpHoldoutFacts, bumpVariantFacts, bumpGameFacts, bumpSliceFacts, bumpStepFacts, bumpStepSliceFacts, bumpAnswerFacts } from "../lib/analytics.server";
import { recordHoldoutVisitor } from "../lib/attribution.server";
import { shopDate } from "../lib/dates";
import {
  TRACK_VISITOR,
  clientIp,
  proxyRateLimiter,
  visitorKey,
} from "../lib/rate-limit";
import {
  contentLengthTooLarge,
  isKnownTrackEvent,
  isUuid,
  parseTrackDevice,
  parseTrackVisitorType,
  requestCountry,
  trackEventToVariantFacts,
} from "../lib/proxy-contract";
import { sliceContextFromRequest } from "../lib/report-filters";
import { durationBucket } from "../lib/game-report";

type TrackItem = {
  campaignId?: unknown;
  event?: unknown;
  variantId?: unknown;
  stepId?: unknown;
  payload?: unknown;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    const { shop } = await authenticateStorefrontProxy(request);
    if (!shop.billing_plan_name) {
      return Response.json({ ok: true }, { headers: jsonHeaders });
    }
    if (contentLengthTooLarge(request)) {
      return Response.json({ ok: true }, { headers: jsonHeaders });
    }

    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ ok: true }, { headers: jsonHeaders });
    }

    const vid = typeof body.vid === "string" ? body.vid : undefined;
    const trackAllowed = proxyRateLimiter.allow(
      visitorKey(shop.id, "track", vid, clientIp(request)),
      TRACK_VISITOR.max,
      TRACK_VISITOR.windowMs,
    );
    if (!trackAllowed) {
      return Response.json({ ok: true }, { headers: jsonHeaders });
    }

    const items: TrackItem[] = Array.isArray(body.events)
      ? (body.events as TrackItem[])
      : [{ campaignId: body.campaignId, event: body.event }];

    const reportDate = shopDate(new Date(), shop.iana_timezone) ?? new Date().toISOString().slice(0, 10);
    const device = parseTrackDevice(body.device);
    const visitorType = parseTrackVisitorType(body.visitorType);
    const slice = sliceContextFromRequest({
      country: requestCountry(request),
      pageType: typeof body.pageType === "string" ? body.pageType : "",
      search: typeof body.search === "string" ? body.search : "",
    });

    for (const item of items) {
      const campaignId = String(item?.campaignId || "");
      const event = String(item?.event || "");
      if (!campaignId || !event || !isKnownTrackEvent(event)) continue;
      const campaign = await getCampaign(shop.id, campaignId);
      if (!campaign) continue;
      if (event === "holdout_session" || event === "exposed_session") {
        await bumpHoldoutFacts({
          shopId: shop.id,
          campaignId: campaign.id,
          reportDate,
          holdoutSessions: event === "holdout_session" ? 1 : 0,
          exposedSessions: event === "exposed_session" ? 1 : 0,
        });
        if (event === "holdout_session") {
          const payload =
            item.payload && typeof item.payload === "object"
              ? (item.payload as Record<string, unknown>)
              : {};
          const customerId =
            payload.customerId != null
              ? String(payload.customerId)
              : typeof body.customerId === "string"
                ? body.customerId
                : "";
          await recordHoldoutVisitor({
            shopId: shop.id,
            campaignId: campaign.id,
            visitorId: vid || "",
            shopifyCustomerId: customerId || null,
          }).catch(() => undefined);
        }
        continue;
      }
      await bumpFacts({
        shopId: shop.id,
        campaignId: campaign.id,
        reportDate,
        impressions: event === "impression" ? 1 : 0,
        uniqueVisitors: event === "unique" ? 1 : 0,
        formOpens: event === "open" ? 1 : 0,
        closes: event === "close" ? 1 : 0,
      });
      if (event === "impression" && vid) {
        const { resolveShownDelay } = await import("../lib/auto-delay");
        const { parseShopExtraSettings } = await import("../lib/shop-settings");
        const { bumpDelayFacts } = await import("../lib/analytics.server");
        await bumpDelayFacts({
          shopId: shop.id,
          delaySeconds: resolveShownDelay(vid, parseShopExtraSettings(shop.settings).autoDelaySeconds),
          reportDate,
          impressions: 1,
        });
      }
      const variantId = typeof item.variantId === "string" ? item.variantId : "";
      const variantDelta = trackEventToVariantFacts(event);
      if (variantDelta && isUuid(variantId)) {
        const payload =
          item.payload && typeof item.payload === "object"
            ? (item.payload as Record<string, unknown>)
            : {};
        await bumpVariantFacts({
          shopId: shop.id,
          campaignId: campaign.id,
          variantId,
          reportDate,
          impressions: variantDelta.impressions,
          opens: variantDelta.opens,
          closes: variantDelta.closes,
          gameStarts: variantDelta.gameStarts,
          gameCompletes: variantDelta.gameCompletes,
          stepAdvances: variantDelta.stepAdvances,
        });
        const durationMs = Number(payload.durationMs);
        await bumpGameFacts({
          shopId: shop.id,
          campaignId: campaign.id,
          variantId,
          reportDate,
          device,
          visitorType,
          impressions: variantDelta.impressions,
          gameStarts: variantDelta.gameStarts,
          gameCompletes: variantDelta.gameCompletes,
          durationBucket: event === "game_complete" ? durationBucket(durationMs) : null,
        });
        await bumpSliceFacts({
          shopId: shop.id,
          campaignId: campaign.id,
          variantId,
          reportDate,
          device,
          visitorType,
          country: slice.country,
          utmSource: slice.utmSource,
          utmMedium: slice.utmMedium,
          utmCampaign: slice.utmCampaign,
          pageType: slice.pageType,
          impressions: variantDelta.impressions,
          gameStarts: variantDelta.gameStarts,
          gameCompletes: variantDelta.gameCompletes,
          durationBucket: event === "game_complete" ? durationBucket(durationMs) : null,
        });
        const stepId = typeof item.stepId === "string" ? item.stepId.trim() : "";
        if (stepId && (event === "step_view" || event === "step_advance" || event === "close")) {
          const stepDelta = {
            shopId: shop.id,
            variantId,
            stepId,
            reportDate,
            device,
            visitorType,
            views: event === "step_view" ? 1 : 0,
            advances: event === "step_advance" ? 1 : 0,
            exits: event === "close" ? 1 : 0,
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
        if (event === "answer") {
          const questionKey = String(payload.questionKey || "").trim();
          const value = String(payload.value || "").trim();
          const answerStep = stepId || String(payload.stepId || "").trim();
          if (questionKey && value && answerStep) {
            await bumpAnswerFacts({
              shopId: shop.id,
              variantId,
              stepId: answerStep,
              answerKey: value,
              reportDate,
              questionKey,
              count: 1,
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
      }
    }

    return Response.json({ ok: true }, { headers: jsonHeaders });
  } catch {
    return Response.json({ ok: true }, { headers: jsonHeaders });
  }
};

export const loader = () => new Response(null, { status: 405 });
