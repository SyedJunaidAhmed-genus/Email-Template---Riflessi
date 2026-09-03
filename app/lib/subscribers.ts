export type SubscriberListRow = {
  id: string;
  email: string | null;
  phone: string | null;
  campaignId: string | null;
  campaignName: string;
  variantId: string | null;
  variantName: string;
  gameId: string | null;
  gameName: string;
  answersLabel: string;
  emailConsent: boolean;
  smsConsent: boolean;
  consentLabel: string;
  klaviyoStatus: string;
  codeIssued: string;
  attributedRevenue: number;
  consentSnapshot: unknown;
  createdAt: string;
};

export function consentLabel(email: boolean, sms: boolean): string {
  if (email && sms) return "Email · SMS";
  if (sms) return "SMS";
  if (email) return "Email";
  return "—";
}

export function formatAnswers(raw: unknown): string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "—";
  const parts = Object.entries(raw as Record<string, unknown>)
    .map(([key, value]) => {
      if (value == null || value === "") return "";
      return `${key}=${String(value)}`;
    })
    .filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

export function subscribersListCsv(rows: SubscriberListRow[]): string {
  const header = [
    "email",
    "phone",
    "campaign",
    "variant",
    "game",
    "answers",
    "consent",
    "klaviyo",
    "code",
    "attributed_revenue",
    "captured",
  ].join(",");
  const lines = rows.map((row) =>
    [
      csvEscape(row.email || ""),
      csvEscape(row.phone || ""),
      csvEscape(row.campaignName),
      csvEscape(row.variantName),
      csvEscape(row.gameName),
      csvEscape(row.answersLabel),
      csvEscape(row.consentLabel),
      csvEscape(row.klaviyoStatus),
      csvEscape(row.codeIssued),
      csvEscape(String(row.attributedRevenue)),
      csvEscape(row.createdAt),
    ].join(","),
  );
  return [header, ...lines].join("\n");
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
