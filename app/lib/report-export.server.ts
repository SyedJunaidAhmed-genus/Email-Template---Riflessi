import { randomBytes } from "node:crypto";
import supabase from "../db.server";
import { embeddedRedirect } from "./embedded-app.server";
import { enqueueJob } from "./jobs.server";
import {
  csvAttachmentHeaders,
  exportLinkEmail,
  shouldQueueReportExport,
  type ReportExportKind,
} from "./report-export";

export { shouldQueueReportExport, csvAttachmentHeaders };

export async function finishCsvExport(input: {
  request: Request;
  shopId: string;
  shopDomain: string;
  filename: string;
  kind: ReportExportKind;
  rowCount: number;
  csv: string;
}): Promise<Response | null> {
  const url = new URL(input.request.url);
  if (url.searchParams.get("export") !== "csv" && url.searchParams.get("export") !== "subscribers") {
    return null;
  }
  if (shouldQueueReportExport(input.rowCount)) {
    await enqueueReportExport({
      shopId: input.shopId,
      shopDomain: input.shopDomain,
      kind: input.kind,
      filename: input.filename,
      search: url.search,
      origin: url.origin,
    });
    url.searchParams.delete("export");
    url.searchParams.set("queued", "1");
    embeddedRedirect(input.request, `${url.pathname}${url.search}`);
  }
  return new Response(input.csv, { headers: csvAttachmentHeaders(input.filename) });
}

export async function enqueueReportExport(input: {
  shopId: string;
  shopDomain: string;
  kind: ReportExportKind;
  filename: string;
  search: string;
  origin: string;
}): Promise<void> {
  const token = randomBytes(24).toString("hex");
  const { data, error } = await supabase
    .from("report_exports")
    .insert({
      shop_id: input.shopId,
      token,
      kind: input.kind,
      filename: input.filename,
      status: "queued",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message || "Could not queue export");
  await enqueueJob({
    shopId: input.shopId,
    shopDomain: input.shopDomain,
    type: "report_export",
    payload: {
      exportId: String(data.id),
      token,
      kind: input.kind,
      filename: input.filename,
      search: input.search,
      origin: input.origin,
    },
  });
}

export async function runReportExportJob(job: {
  shop_id: string;
  shop_domain: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  const exportId = String(job.payload.exportId || "");
  const token = String(job.payload.token || "");
  const kind = String(job.payload.kind || "") as ReportExportKind;
  const filename = String(job.payload.filename || "report.csv");
  const search = String(job.payload.search || "");
  const origin = String(job.payload.origin || "").replace(/\/$/, "");
  if (!exportId) throw new Error("Missing export id");
  const csv = await buildExportCsv({ shopId: job.shop_id, kind, search });
  const { data: shopRow } = await supabase.from("shops").select("email").eq("id", job.shop_id).maybeSingle();
  const to = String(shopRow?.email || "").trim();
  const base = (process.env.SHOPIFY_APP_URL || origin).replace(/\/$/, "");
  const url = `${base}/app/reports/export/${token}`;
  await supabase
    .from("report_exports")
    .update({ csv_text: csv, status: "ready", error: null })
    .eq("id", exportId);
  if (!to) throw new Error("Shop has no email for the export link");
  const message = exportLinkEmail({ to, filename, url });
  await deliverExportEmail(message);
  await supabase
    .from("report_exports")
    .update({ emailed_to: to, emailed_at: new Date().toISOString() })
    .eq("id", exportId);
}

export async function loadShopExport(shopId: string, token: string): Promise<{ filename: string; csv: string } | null> {
  const { data, error } = await supabase
    .from("report_exports")
    .select("filename, csv_text, status")
    .eq("shop_id", shopId)
    .eq("token", token)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.status !== "ready" || !data.csv_text) return null;
  return { filename: String(data.filename), csv: String(data.csv_text) };
}

export async function deliverExportEmail(
  message: { to: string; subject: string; text: string },
  post: typeof fetch = fetch,
): Promise<void> {
  const endpoint = process.env.TRANSACTIONAL_EMAIL_URL;
  if (!endpoint) {
    console.error("report export email skipped: TRANSACTIONAL_EMAIL_URL is not set");
    return;
  }
  const response = await post(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
  if (!response.ok) throw new Error(`Export email failed (${response.status})`);
}

async function buildExportCsv(input: { shopId: string; kind: ReportExportKind; search: string }): Promise<string> {
  const params = new URLSearchParams(input.search.startsWith("?") ? input.search.slice(1) : input.search);
  const { getShopById } = await import("./shop.server");
  const shop = await getShopById(input.shopId);
  if (!shop) throw new Error("Shop not found");
  const { resolveRange } = await import("./dates");
  const { parseReportFilters, sliceQuery, hasDimensionFilters, hasCodeSliceFilters, variantsMatchingFilters, needsSliceFacts } =
    await import("./report-filters");
  const range = resolveRange(params.get("range"), shop.iana_timezone, params.get("start"), params.get("end"));
  const filters = parseReportFilters(params);

  if (input.kind === "attributed" || input.kind === "driven") {
    const { loadAttributedOrderRows } = await import("./analytics.server");
    const { attributedOrderCsv } = await import("./attribution-report");
    const rows = await loadAllAttributed({
      shopId: input.shopId,
      start: range.start,
      end: range.end,
      campaignId: filters.campaignId || undefined,
      variantId: filters.variantId || undefined,
      gameId: filters.gameId || undefined,
      country: filters.country || undefined,
      pageType: filters.pageType || undefined,
      utmSource: filters.utmSource || undefined,
      utmMedium: filters.utmMedium || undefined,
      utmCampaign: filters.utmCampaign || undefined,
      device: filters.device !== "all" ? filters.device : undefined,
      visitorType: filters.visitorType !== "all" ? filters.visitorType : undefined,
      drivenOnly: input.kind === "driven",
    });
    return attributedOrderCsv(rows);
  }

  if (input.kind === "ltv") {
    const { loadLtvFacts } = await import("./analytics.server");
    const { ltvCsv, mergeLtvFacts } = await import("./attribution-report");
    const facts = mergeLtvFacts(
      await loadLtvFacts({
        shopId: input.shopId,
        start: range.start,
        end: range.end,
        campaignId: filters.campaignId || undefined,
        variantId: filters.variantId || undefined,
        gameId: filters.gameId || undefined,
        ...sliceQuery(filters),
      }),
    );
    return ltvCsv(facts.map((row) => ({ ...row, ltv: row.subscribers ? row.revenue / row.subscribers : 0 })));
  }

  if (input.kind === "codes") {
    const { loadCodeFacts, loadShopOrderTotals, loadVariantGameIds } = await import("./analytics.server");
    const { listRewards } = await import("./rewards.server");
    const { baselineAov, codePerformanceCsv, mergeCodeFacts, toCodePerformance } = await import("./attribution-report");
    const [rewards, store, variants] = await Promise.all([
      listRewards(input.shopId),
      loadShopOrderTotals(input.shopId, range.start, range.end),
      loadVariantGameIds(input.shopId),
    ]);
    const matching = variantsMatchingFilters(variants, filters);
    const facts = await loadCodeFacts({
      shopId: input.shopId,
      start: range.start,
      end: range.end,
      sliced: hasCodeSliceFilters(filters),
      ...sliceQuery(filters),
      variantIds: filters.gameId ? matching.map((row) => row.id) : undefined,
    });
    const names = Object.fromEntries(rewards.map((row) => [row.id, row.name]));
    return codePerformanceCsv(toCodePerformance(mergeCodeFacts(facts), names, baselineAov(store.orders, store.revenue)));
  }

  if (input.kind === "answers" || input.kind === "answer-performance") {
    const { loadAnswerFacts, loadVariantQuestions } = await import("./analytics.server");
    const { answersCsv, answerPerformanceCsv, buildAnswerPerformance, buildAnswerShares, mergeAnswerQuestions } =
      await import("./answers");
    const variants = await loadVariantQuestions(input.shopId);
    const matching = variantsMatchingFilters(variants, filters);
    const facts = await loadAnswerFacts({
      shopId: input.shopId,
      start: range.start,
      end: range.end,
      sliced: hasDimensionFilters(filters),
      ...sliceQuery(filters),
      variantIds: filters.campaignId || filters.gameId || filters.variantId ? matching.map((row) => row.id) : undefined,
    });
    const questions = mergeAnswerQuestions(matching.map((row) => row.answerQuestions));
    const factRows = facts.map((row) => ({
      questionKey: row.questionKey,
      answerKey: row.answerKey,
      count: row.count,
      submits: row.submits,
      attributedRevenue: row.attributedRevenue,
    }));
    if (input.kind === "answers") return answersCsv(buildAnswerShares(questions, factRows));
    return answerPerformanceCsv(buildAnswerPerformance(questions, factRows));
  }

  if (input.kind === "subscribers") {
    const { listSubscribers } = await import("./subscribers.server");
    const { subscribersListCsv } = await import("./subscribers");
    const rows = [];
    const page = 2000;
    let offset = 0;
    for (;;) {
      const chunk = await listSubscribers({
        shopId: input.shopId,
        query: params.get("q") || null,
        campaignId: params.get("campaignId") || null,
        variantId: params.get("variantId") || null,
        gameId: params.get("gameId") || null,
        klaviyo: params.get("klaviyo") || null,
        consent: params.get("consent") || null,
        limit: page,
        offset,
      });
      rows.push(...chunk.rows);
      if (chunk.rows.length < page) break;
      offset += page;
    }
    return subscribersListCsv(rows);
  }

  if (input.kind === "settings-subscribers") {
    const { listAllSubscribersForExport } = await import("./shop-settings.server");
    const { subscribersCsv } = await import("./shop-settings");
    const rows = [];
    const page = 2000;
    let offset = 0;
    for (;;) {
      const chunk = await listAllSubscribersForExport(input.shopId, page, offset);
      rows.push(...chunk);
      if (chunk.length < page) break;
      offset += page;
    }
    return subscribersCsv(rows);
  }

  if (input.kind === "ab-tests") {
    const { listAbHistory } = await import("./ab-tests.server");
    const rows = await listAbHistory(input.shopId);
    const header = "name,campaign,started,ended,variants,outcome,winner";
    const lines = rows.map((row) =>
      [
        csvCell(row.name),
        csvCell(row.campaignName),
        csvCell(row.startedAt.slice(0, 10)),
        csvCell(row.endedAt ? row.endedAt.slice(0, 10) : ""),
        csvCell(row.variantSnapshot.map((variant) => variant.name).join(" · ")),
        csvCell(row.outcome),
        csvCell(row.winnerName || ""),
      ].join(","),
    );
    return [header, ...lines].join("\n");
  }

  if (input.kind === "campaigns") {
    const { listCampaigns } = await import("./campaigns.server");
    const {
      loadCampaignCodesIssued,
      loadCampaignFacts,
      loadSliceDetailRows,
      loadVariantGameIds,
      sliceRowsToCampaignFacts,
      sumCodesIssued,
    } = await import("./analytics.server");
    const { buildCampaignRows, campaignRowsToCsv, parseCampaignSort, sortCampaignRows } = await import("./dashboard");
    const campaigns = await listCampaigns(input.shopId);
    const sort = parseCampaignSort(params.get("sort"), params.get("dir"));
    const grain = sliceQuery(filters);
    const empty = { impressions: 0, submits: 0, emails_captured: 0, sms_captured: 0, attributed_revenue: 0 };
    type CampaignFactMap = Record<string, typeof empty>;
    const emptyCampaignMap: CampaignFactMap = {};
    const sliced = hasCodeSliceFilters(filters);
    const [campaignFacts, previousCampaignFacts, codeRows, sliceRows, previousSliceRows, variants] = await Promise.all([
      sliced ? Promise.resolve(emptyCampaignMap) : loadCampaignFacts(input.shopId, range.start, range.end),
      filters.compare && !sliced
        ? loadCampaignFacts(input.shopId, range.compareStart, range.compareEnd)
        : Promise.resolve(emptyCampaignMap),
      sliced
        ? loadCampaignCodesIssued(input.shopId, range.start, range.end, { sliced: true, ...grain })
        : loadCampaignCodesIssued(input.shopId, range.start, range.end),
      sliced
        ? loadSliceDetailRows({ shopId: input.shopId, start: range.start, end: range.end, ...grain })
        : Promise.resolve([]),
      sliced && filters.compare
        ? loadSliceDetailRows({
            shopId: input.shopId,
            start: range.compareStart,
            end: range.compareEnd,
            ...grain,
          })
        : Promise.resolve([]),
      loadVariantGameIds(input.shopId),
    ]);
    const gameByVariant = new Map(variants.map((row) => [row.id, row.primaryGameId]));
    const facts = sliced
      ? sliceRowsToCampaignFacts(
          sliceRows.filter((row) => !filters.gameId || gameByVariant.get(row.variantId) === filters.gameId),
        )
      : campaignFacts;
    const previousFacts = sliced
      ? sliceRowsToCampaignFacts(
          previousSliceRows.filter((row) => !filters.gameId || gameByVariant.get(row.variantId) === filters.gameId),
        )
      : previousCampaignFacts;
    const codes = sumCodesIssued(codeRows, gameByVariant, filters.gameId || undefined);
    let campaignRows = sortCampaignRows(
      buildCampaignRows(
        campaigns.map((campaign) => ({
          id: campaign.id,
          name: campaign.name,
          status: campaign.status,
          current: facts[campaign.id] ?? empty,
          previous: previousFacts[campaign.id] ?? empty,
          codesIssued: codes[campaign.id] ?? 0,
          attributedRevenue: (facts[campaign.id] ?? empty).attributed_revenue,
        })),
        { compare: filters.compare },
      ),
      sort.key,
      sort.dir,
    );
    if (filters.campaignId) campaignRows = campaignRows.filter((row) => row.id === filters.campaignId);
    return campaignRowsToCsv(campaignRows, shop.currency_code || "USD");
  }

  if (input.kind === "games") {
    const { loadGameFacts, loadSliceFacts, loadVariantGameIds } = await import("./analytics.server");
    const { gameReportCsv, mergeGameFacts, toReportRow } = await import("./game-report");
    const { editorGame } = await import("@email-popup/games");
    const grain = sliceQuery(filters);
    const loadTable = needsSliceFacts(filters) ? loadSliceFacts : loadGameFacts;
    const [variants, tableFacts] = await Promise.all([
      loadVariantGameIds(input.shopId),
      loadTable({ shopId: input.shopId, start: range.start, end: range.end, ...grain }),
    ]);
    const byVariant = new Map(variants.map((row) => [row.id, row]));
    const facts = mergeGameFacts(
      tableFacts.flatMap((row) => {
        const gameId = byVariant.get(row.variantId)?.primaryGameId;
        if (!gameId) return [];
        if (filters.gameId && gameId !== filters.gameId) return [];
        return [
          {
            gameId,
            gameName: editorGame(gameId)?.meta.name || gameId,
            impressions: row.impressions,
            gameStarts: row.gameStarts,
            gameCompletes: row.gameCompletes,
            submits: row.submits,
            emails: row.emails,
            attributedRevenue: "attributedRevenue" in row ? Number(row.attributedRevenue || 0) : 0,
            durationBuckets: "durationBuckets" in row && Array.isArray(row.durationBuckets) ? row.durationBuckets : Array(16).fill(0),
          },
        ];
      }),
    );
    return gameReportCsv(facts.map((row) => toReportRow(row)));
  }

  if (input.kind === "funnel") {
    const { loadGameFacts, loadSliceFacts, loadStepFacts, loadVariantFunnels } = await import("./analytics.server");
    const { buildFunnel, funnelCsv, parseFunnelSteps } = await import("./funnel");
    const grain = sliceQuery(filters);
    const [variants, tableFacts] = await Promise.all([
      loadVariantFunnels(input.shopId),
      (needsSliceFacts(filters) ? loadSliceFacts : loadGameFacts)({
        shopId: input.shopId,
        start: range.start,
        end: range.end,
        ...grain,
      }),
    ]);
    const visible = variantsMatchingFilters(variants, filters);
    const withImpressions = tableFacts.find(
      (row) => row.impressions > 0 && visible.some((variant) => variant.id === row.variantId),
    );
    const selected =
      visible.find((row) => row.id === filters.variantId) ??
      visible.find((row) => row.id === withImpressions?.variantId) ??
      visible[0];
    const factsForVariant = tableFacts.find((row) => row.variantId === selected?.id);
    const stepFacts = selected
      ? await loadStepFacts({
          shopId: input.shopId,
          start: range.start,
          end: range.end,
          device: grain.device,
          visitorType: grain.visitorType,
          variantId: selected.id,
          sliced: hasDimensionFilters(filters),
          country: grain.country,
          utmSource: grain.utmSource,
          utmMedium: grain.utmMedium,
          utmCampaign: grain.utmCampaign,
          pageType: grain.pageType,
        })
      : {};
    const hops = selected
      ? buildFunnel({
          impressions: factsForVariant?.impressions ?? 0,
          gameStarts: factsForVariant?.gameStarts ?? 0,
          gameCompletes: factsForVariant?.gameCompletes ?? 0,
          steps: parseFunnelSteps(selected.funnelSteps),
          stepFacts,
        })
      : [];
    return funnelCsv(hops);
  }

  throw new Error(`Unknown export kind ${input.kind}`);
}

async function loadAllAttributed(
  input: Parameters<typeof import("./analytics.server").loadAttributedOrderRows>[0],
) {
  const { loadAttributedOrderRows } = await import("./analytics.server");
  const page = 2000;
  const rows = [];
  let offset = 0;
  for (;;) {
    const chunk = await loadAttributedOrderRows({ ...input, limit: page, offset });
    rows.push(...chunk);
    if (chunk.length < page) break;
    offset += page;
  }
  return rows;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
