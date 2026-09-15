import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { embeddedRedirect } from "./embedded-app.server";
import { legacyReportPath, type ReportType } from "./report-types";

export function loadLegacyReport(type: ReportType) {
  return ({ request }: LoaderFunctionArgs) => {
    embeddedRedirect(request, legacyReportPath(request, type));
  };
}

export const legacyReportHeaders: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
