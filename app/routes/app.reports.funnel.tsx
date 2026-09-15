import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("funnel");
export default function FunnelReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
