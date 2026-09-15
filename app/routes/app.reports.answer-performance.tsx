import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("answer-performance");
export default function AnswerPerformanceReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
