import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("attributed");
export default function AttributedReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
