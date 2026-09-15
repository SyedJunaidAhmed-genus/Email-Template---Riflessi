import type { DeviceGrain, VisitorGrain } from "./game-report.ts";
import { parseDeviceGrain, parseVisitorGrain } from "./game-report.ts";

export type ReportFilters = {
  campaignId: string;
  variantId: string;
  gameId: string;
  device: DeviceGrain;
  visitorType: VisitorGrain;
  country: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  pageType: string;
  compare: boolean;
};

const EMPTY: ReportFilters = {
  campaignId: "",
  variantId: "",
  gameId: "",
  device: "all",
  visitorType: "all",
  country: "",
  utmSource: "",
  utmMedium: "",
  utmCampaign: "",
  pageType: "",
  compare: true,
};

export function clipFilterToken(value: string, max = 64): string {
  return value.trim().slice(0, max);
}

export function normalizeCountryFilter(value: string): string {
  const code = clipFilterToken(value, 2).toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : "";
}

export function normalizePageTypeFilter(value: string): string {
  return clipFilterToken(value, 32).toLowerCase();
}

export function utmFromSearch(search: string): {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
} {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { utmSource: "", utmMedium: "", utmCampaign: "" };
  }
  return {
    utmSource: clipFilterToken(params.get("utm_source") || "").toLowerCase(),
    utmMedium: clipFilterToken(params.get("utm_medium") || "").toLowerCase(),
    utmCampaign: clipFilterToken(params.get("utm_campaign") || "").toLowerCase(),
  };
}

const ALL_CHOICE = "all";

export function parseChoiceFilter(value: string | null): string {
  const token = clipFilterToken(value || "", 64);
  if (!token || token.toLowerCase() === ALL_CHOICE || /^all\s/i.test(token)) return "";
  return token;
}

export function parseReportFilters(params: URLSearchParams): ReportFilters {
  return {
    campaignId: parseChoiceFilter(params.get("campaign")),
    variantId: parseChoiceFilter(params.get("variant")),
    gameId: parseChoiceFilter(params.get("game")),
    device: parseDeviceGrain(params.get("device")),
    visitorType: parseVisitorGrain(params.get("visitor")),
    country: normalizeCountryFilter(params.get("country") || ""),
    utmSource: clipFilterToken(params.get("utm_source") || "").toLowerCase(),
    utmMedium: clipFilterToken(params.get("utm_medium") || "").toLowerCase(),
    utmCampaign: clipFilterToken(params.get("utm_campaign") || "").toLowerCase(),
    pageType: normalizePageTypeFilter(params.get("page_type") || ""),
    compare: params.get("compare") !== "0",
  };
}

export function sliceQuery(filters: ReportFilters): {
  device: string;
  visitorType: string;
  campaignId?: string;
  variantId?: string;
  country?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  pageType?: string;
} {
  return {
    device: filters.device,
    visitorType: filters.visitorType,
    ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
    ...(filters.variantId ? { variantId: filters.variantId } : {}),
    ...(filters.country ? { country: filters.country } : {}),
    ...(filters.utmSource ? { utmSource: filters.utmSource } : {}),
    ...(filters.utmMedium ? { utmMedium: filters.utmMedium } : {}),
    ...(filters.utmCampaign ? { utmCampaign: filters.utmCampaign } : {}),
    ...(filters.pageType ? { pageType: filters.pageType } : {}),
  };
}

export function sliceContextFromRequest(input: {
  country?: string | null;
  pageType?: string | null;
  search?: string | null;
  pageUrl?: string | null;
}): {
  country: string;
  pageType: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
} {
  let utm = utmFromSearch(input.search || "");
  if (!utm.utmSource && input.pageUrl) {
    try {
      utm = utmFromSearch(new URL(input.pageUrl).search);
    } catch {
      /* ignore */
    }
  }
  return {
    country: normalizeCountryFilter(input.country || ""),
    pageType: normalizePageTypeFilter(input.pageType || ""),
    utmSource: utm.utmSource,
    utmMedium: utm.utmMedium,
    utmCampaign: utm.utmCampaign,
  };
}

export function needsSliceFacts(filters: ReportFilters): boolean {
  return Boolean(
    filters.country || filters.utmSource || filters.utmMedium || filters.utmCampaign || filters.pageType,
  );
}

export function hasDimensionFilters(filters: ReportFilters): boolean {
  return (
    needsSliceFacts(filters) || filters.device !== "all" || filters.visitorType !== "all"
  );
}

export function hasCodeSliceFilters(filters: ReportFilters): boolean {
  return (
    hasDimensionFilters(filters) ||
    Boolean(filters.campaignId || filters.variantId || filters.gameId)
  );
}

export function variantsMatchingFilters<
  T extends { id: string; campaignId: string; primaryGameId?: string | null },
>(variants: T[], filters: ReportFilters): T[] {
  return variants.filter((row) => {
    if (filters.campaignId && row.campaignId !== filters.campaignId) return false;
    if (filters.variantId && row.id !== filters.variantId) return false;
    if (filters.gameId && row.primaryGameId !== filters.gameId) return false;
    return true;
  });
}

export function reportFilterParams(
  filters: ReportFilters,
  extra: Record<string, string> = {},
): Record<string, string> {
  const out: Record<string, string> = { ...extra };
  if (filters.campaignId) out.campaign = filters.campaignId;
  if (filters.variantId) out.variant = filters.variantId;
  if (filters.gameId) out.game = filters.gameId;
  if (filters.device !== "all") out.device = filters.device;
  if (filters.visitorType !== "all") out.visitor = filters.visitorType;
  if (filters.country) out.country = filters.country;
  if (filters.utmSource) out.utm_source = filters.utmSource;
  if (filters.utmMedium) out.utm_medium = filters.utmMedium;
  if (filters.utmCampaign) out.utm_campaign = filters.utmCampaign;
  if (filters.pageType) out.page_type = filters.pageType;
  if (!filters.compare) out.compare = "0";
  return out;
}

export function matchesReportSlice(
  row: {
    campaignId?: string;
    variantId?: string;
    gameId?: string;
    country?: string;
    pageType?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
  },
  filters: ReportFilters,
): boolean {
  if (filters.campaignId && row.campaignId !== filters.campaignId) return false;
  if (filters.variantId && row.variantId !== filters.variantId) return false;
  if (filters.gameId && row.gameId !== filters.gameId) return false;
  if (filters.country && normalizeCountryFilter(row.country || "") !== filters.country) return false;
  if (filters.pageType && normalizePageTypeFilter(row.pageType || "") !== filters.pageType) return false;
  if (filters.utmSource && (row.utmSource || "").toLowerCase() !== filters.utmSource) return false;
  if (filters.utmMedium && (row.utmMedium || "").toLowerCase() !== filters.utmMedium) return false;
  if (filters.utmCampaign && (row.utmCampaign || "").toLowerCase() !== filters.utmCampaign) return false;
  return true;
}

export { EMPTY as EMPTY_REPORT_FILTERS };
