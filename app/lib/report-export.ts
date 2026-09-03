export const REPORT_EXPORT_INLINE_MAX = 5000;

export type ReportExportKind =
  | "campaigns"
  | "games"
  | "funnel"
  | "attributed"
  | "driven"
  | "ltv"
  | "codes"
  | "answers"
  | "answer-performance"
  | "subscribers"
  | "settings-subscribers"
  | "ab-tests";

export function shouldQueueReportExport(rowCount: number): boolean {
  return rowCount > REPORT_EXPORT_INLINE_MAX;
}

export function exportQueuedCopy(email: string | null | undefined): string {
  const to = String(email || "").trim();
  if (to) return `This export is over 5,000 rows. A download link will be emailed to ${to}.`;
  return "This export is over 5,000 rows. A download link will be emailed to the shop email on file.";
}

export function exportLinkEmail(input: { to: string; filename: string; url: string }): {
  to: string;
  subject: string;
  text: string;
} {
  return {
    to: input.to,
    subject: `Your CSV export is ready (${input.filename})`,
    text: `Your report export is ready.\n\n${input.filename}\n${input.url}\n`,
  };
}

export function csvAttachmentHeaders(filename: string): Record<string, string> {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
  };
}
