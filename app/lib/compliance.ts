/** Shop legal fields and SMS consent copy (SPEC 19.3). */

export const COMPLIANCE_CONFIRM_LABEL =
  "I have checked these fields and confirm they are correct";

export const SMS_CONSENT_TEMPLATE =
  "By providing your phone number and clicking the button, you agree to receive recurring automated marketing text messages from {{legal_name}} at the number provided. Consent is not a condition of purchase. Message and data rates may apply. Message frequency varies. Reply HELP for help, STOP to unsubscribe. See our {{terms_url}} and {{privacy_url}}.";

export type LegalSettings = {
  legalName: string;
  termsUrl: string;
  privacyUrl: string;
  complianceConfirmed: boolean;
};

export function parseLegalSettings(raw: unknown): LegalSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    legalName: String(value.legal_name ?? value.legalName ?? "").trim(),
    termsUrl: String(value.terms_url ?? value.termsUrl ?? "").trim(),
    privacyUrl: String(value.privacy_url ?? value.privacyUrl ?? "").trim(),
    complianceConfirmed: Boolean(value.compliance_confirmed ?? value.complianceConfirmed),
  };
}

export function legalSettingsPatch(settings: LegalSettings): {
  legal_name: string;
  terms_url: string;
  privacy_url: string;
  compliance_confirmed: boolean;
} {
  return {
    legal_name: settings.legalName,
    terms_url: settings.termsUrl,
    privacy_url: settings.privacyUrl,
    compliance_confirmed: settings.complianceConfirmed,
  };
}

export function legalFieldsReady(settings: LegalSettings): boolean {
  return Boolean(settings.legalName && settings.termsUrl && settings.privacyUrl);
}

export function composeSmsConsentText(settings: LegalSettings): string {
  return SMS_CONSENT_TEMPLATE.replaceAll("{{legal_name}}", settings.legalName || "us")
    .replaceAll("{{terms_url}}", settings.termsUrl || "terms")
    .replaceAll("{{privacy_url}}", settings.privacyUrl || "privacy");
}

export function composeEmailConsentText(settings: LegalSettings): string {
  if (!settings.legalName) return "I agree to receive email updates.";
  return `I agree to receive email updates from ${settings.legalName}.`;
}

export function smsPublishBlocked(settings: LegalSettings): string | null {
  if (!legalFieldsReady(settings)) {
    return "Add legal name, terms URL, and privacy URL in Settings before publishing an SMS campaign.";
  }
  if (!settings.complianceConfirmed) {
    return `Tick “${COMPLIANCE_CONFIRM_LABEL}” in Settings before publishing an SMS campaign.`;
  }
  return null;
}

export type ConsentSnapshot = {
  at: string;
  ip: string | null;
  userAgent: string | null;
  sms: { checked: boolean; text: string };
  email: { checked: boolean; text: string };
};

export function buildConsentSnapshot(input: {
  ip?: string | null;
  userAgent?: string | null;
  smsChecked: boolean;
  smsText: string;
  emailChecked: boolean;
  emailText: string;
  at?: string;
}): ConsentSnapshot {
  return {
    at: input.at ?? new Date().toISOString(),
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    sms: { checked: input.smsChecked, text: input.smsText },
    email: { checked: input.emailChecked, text: input.emailText },
  };
}

export function appendConsentSnapshot(
  existing: unknown,
  next: ConsentSnapshot,
): { versions: ConsentSnapshot[] } {
  const current =
    existing && typeof existing === "object"
      ? (existing as { versions?: ConsentSnapshot[] })
      : {};
  const versions = Array.isArray(current.versions) ? current.versions.slice() : [];
  versions.push(next);
  return { versions };
}

export function repeatCapturePatch(
  existing: {
    consent_snapshot?: unknown;
    phone_normalized?: unknown;
    email_normalized?: unknown;
  },
  input: {
    emailNormalized: string | null;
    phoneNormalized: string | null;
    email?: string | null;
    phone?: string | null;
    emailConsent?: boolean;
    smsConsent?: boolean;
    consentEvent?: ConsentSnapshot;
  },
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (input.consentEvent) {
    patch.consent_snapshot = appendConsentSnapshot(existing.consent_snapshot, input.consentEvent);
  }
  if (input.smsConsent) patch.sms_consent = true;
  if (input.emailNormalized && input.emailConsent !== false) patch.email_consent = true;
  if (input.phoneNormalized && !existing.phone_normalized) {
    patch.phone = input.phone?.trim() || input.phoneNormalized;
    patch.phone_normalized = input.phoneNormalized;
  }
  if (input.emailNormalized && !existing.email_normalized) {
    patch.email = input.email?.trim() || input.emailNormalized;
    patch.email_normalized = input.emailNormalized;
  }
  return patch;
}
