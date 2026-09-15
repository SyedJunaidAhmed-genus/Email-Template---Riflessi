import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("ltv");
export default function LtvReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
