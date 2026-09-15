import { reportFilterParams, type ReportFilters } from "./report-filters.ts";

export const REPORT_TYPES = [
  {
    id: "games",
    label: "Games",
    heading: "Game performance",
    description: "Start rate, completion, submits, and revenue per impression by game.",
  },
  {
    id: "funnel",
    label: "Funnel",
    heading: "Funnel",
    description: "Counts, conversion, and drop-off at each hop in the popup.",
  },
  {
    id: "attributed",
    label: "Attributed orders",
    heading: "Attributed orders",
    description: "Orders from people who signed up through a popup, whether or not they used the code.",
  },
  {
    id: "driven",
    label: "Driven orders",
    heading: "Driven orders",
    description: "Orders that used one of our discount codes. This set is strictly smaller than attributed orders.",
  },
  {
    id: "ltv",
    label: "LTV",
    heading: "LTV",
    description: "Attributed revenue and order count since capture, bucketed by capture month, campaign, and game.",
  },
  {
    id: "codes",
    label: "Code performance",
    heading: "Code performance",
    description: "Issued, redeemed, redemption rate, revenue, and average order value per reward, next to the store baseline AOV.",
  },
  {
    id: "answers",
    label: "Answers",
    heading: "Answers",
    description: "Distribution of quiz answers, from answer facts.",
  },
  {
    id: "answer-performance",
    label: "Performance by answer",
    heading: "Performance by answer",
    description: "Submit rate and revenue per impression grouped by answer.",
  },
] as const;

export type ReportType = (typeof REPORT_TYPES)[number]["id"];

export const DEFAULT_REPORT_TYPE: ReportType = "games";

const REPORT_TYPE_IDS = new Set<string>(REPORT_TYPES.map((row) => row.id));

export function isReportType(value: string | null | undefined): value is ReportType {
  return Boolean(value && REPORT_TYPE_IDS.has(value));
}

export function parseReportType(value: string | null | undefined): ReportType {
  return isReportType(value) ? value : DEFAULT_REPORT_TYPE;
}

export function reportTypeMeta(type: ReportType): (typeof REPORT_TYPES)[number] {
  return REPORT_TYPES.find((row) => row.id === type) ?? REPORT_TYPES[0];
}

export function reportTypeHref(type: ReportType, search: string): string {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  params.set("type", type);
  params.delete("export");
  params.delete("queued");
  return `/app/reports?${params.toString()}`;
}

export function legacyReportPath(request: Request, type: ReportType): string {
  const url = new URL(request.url);
  url.searchParams.set("type", type);
  return `/app/reports?${url.searchParams.toString()}`;
}

export function reportQuery(input: {
  type: ReportType;
  rangePreset: string;
  start: string;
  end: string;
  filters: ReportFilters;
  extra?: Record<string, string>;
}): string {
  const params = new URLSearchParams({
    type: input.type,
    range: input.rangePreset,
    ...reportFilterParams(input.filters, input.extra),
  });
  if (input.rangePreset === "custom") {
    params.set("start", input.start);
    params.set("end", input.end);
  }
  return params.toString();
}
