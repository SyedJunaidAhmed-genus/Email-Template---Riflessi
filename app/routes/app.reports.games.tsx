import { loadLegacyReport, legacyReportHeaders } from "../lib/legacy-report.server";

export const loader = loadLegacyReport("games");
export default function GamesReportRedirect() {
  return null;
}
export const headers = legacyReportHeaders;
