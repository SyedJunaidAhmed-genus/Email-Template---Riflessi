import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("driven");
export default function DrivenReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
