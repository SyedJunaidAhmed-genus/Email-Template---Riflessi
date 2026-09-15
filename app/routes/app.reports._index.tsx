import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { parseReportType } from "../lib/report-types";
import {
  loadAnswerPerformanceReport,
  loadAnswersReport,
  loadAttributedReport,
  loadCodesReport,
  loadDrivenReport,
  loadFunnelReport,
  loadGamesReport,
  loadLtvReport,
} from "../lib/reports.server";
import { AnswerPerformanceReportView, AnswersReportView } from "../components/reports/answers-report";
import { AttributedReportView, DrivenReportView } from "../components/reports/orders-report";
import { CodesReportView } from "../components/reports/codes-report";
import { FunnelReportView } from "../components/reports/funnel-report";
import { GamesReportView } from "../components/reports/games-report";
import { LtvReportView } from "../components/reports/ltv-report";

function typedSearch(request: Request) {
  const url = new URL(request.url);
  const type = parseReportType(url.searchParams.get("type"));
  if (url.searchParams.get("type") !== type) {
    url.searchParams.set("type", type);
    embeddedRedirect(request, `/app/reports?${url.searchParams.toString()}`);
  }
  return type;
}

export const loader = async (args: LoaderFunctionArgs) => {
  const type = typedSearch(args.request);
  switch (type) {
    case "funnel": {
      const data = await loadFunnelReport(args);
      if (data instanceof Response) return data;
      return { type, data };
    }
    case "attributed": {
      const data = await loadAttributedReport(args);
      if (data instanceof Response) return data;
      return { type, data };
    }
    case "driven": {
      const data = await loadDrivenReport(args);
      if (data instanceof Response) return data;
      return { type, data };
    }
    case "ltv": {
      const data = await loadLtvReport(args);
      if (data instanceof Response) return data;
      return { type, data };
    }
    case "codes": {
      const data = await loadCodesReport(args);
      if (data instanceof Response) return data;
      return { type, data };
    }
    case "answers": {
      const data = await loadAnswersReport(args);
      if (data instanceof Response) return data;
      return { type, data };
    }
    case "answer-performance": {
      const data = await loadAnswerPerformanceReport(args);
      if (data instanceof Response) return data;
      return { type, data };
    }
    default: {
      const data = await loadGamesReport(args);
      if (data instanceof Response) return data;
      return { type: "games" as const, data };
    }
  }
};

export default function ReportsIndex() {
  const payload = useLoaderData<typeof loader>();
  switch (payload.type) {
    case "funnel":
      return <FunnelReportView data={payload.data} />;
    case "attributed":
      return <AttributedReportView data={payload.data} />;
    case "driven":
      return <DrivenReportView data={payload.data} />;
    case "ltv":
      return <LtvReportView data={payload.data} />;
    case "codes":
      return <CodesReportView data={payload.data} />;
    case "answers":
      return <AnswersReportView data={payload.data} />;
    case "answer-performance":
      return <AnswerPerformanceReportView data={payload.data} />;
    default:
      return <GamesReportView data={payload.data} />;
  }
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
