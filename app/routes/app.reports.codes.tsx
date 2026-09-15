import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("codes");
export default function CodesReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
