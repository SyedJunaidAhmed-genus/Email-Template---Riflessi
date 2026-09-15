import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("answers");
export default function AnswersReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
