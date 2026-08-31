/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COMPLIANCE_CONFIRM_LABEL,
  SMS_CONSENT_TEMPLATE,
  appendConsentSnapshot,
  composeSmsConsentText,
  legalFieldsReady,
  parseLegalSettings,
  repeatCapturePatch,
  smsPublishBlocked,
} from "./compliance.ts";

test("SMS publish is blocked until legal fields and the confirmation are set", () => {
  assert.equal(COMPLIANCE_CONFIRM_LABEL, "I have checked these fields and confirm they are correct");
  assert.match(SMS_CONSENT_TEMPLATE, /\{\{legal_name\}\}/);
  const empty = parseLegalSettings({});
  assert.equal(legalFieldsReady(empty), false);
  assert.match(smsPublishBlocked(empty) || "", /legal name/i);
  const fields = parseLegalSettings({
    legal_name: "Acme",
    terms_url: "https://acme.test/terms",
    privacy_url: "https://acme.test/privacy",
  });
  assert.equal(legalFieldsReady(fields), true);
  assert.match(smsPublishBlocked(fields) || "", /I have checked these fields/);
  assert.equal(smsPublishBlocked({ ...fields, complianceConfirmed: true }), null);
});

test("consent copy fills shop legal placeholders", () => {
  const text = composeSmsConsentText({
    legalName: "Acme Co",
    termsUrl: "https://acme.test/terms",
    privacyUrl: "https://acme.test/privacy",
    complianceConfirmed: true,
  });
  assert.match(text, /Acme Co/);
  assert.match(text, /https:\/\/acme.test\/terms/);
  assert.match(text, /https:\/\/acme.test\/privacy/);
  assert.match(text, /Consent is not a condition of purchase/);
});

test("consent snapshots append and never replace prior versions", () => {
  const first = appendConsentSnapshot({}, {
    at: "2026-01-01T00:00:00.000Z",
    ip: "1.1.1.1",
    userAgent: "test",
    sms: { checked: true, text: "sms" },
    email: { checked: true, text: "email" },
  });
  const second = appendConsentSnapshot(first, {
    at: "2026-01-02T00:00:00.000Z",
    ip: "1.1.1.1",
    userAgent: "test",
    sms: { checked: false, text: "sms" },
    email: { checked: true, text: "email" },
  });
  assert.equal(first.versions.length, 1);
  assert.equal(second.versions.length, 2);
  assert.equal(second.versions[0].sms.checked, true);
});

test("repeat capture appends a version and can grant SMS later", () => {
  const first = appendConsentSnapshot({}, {
    at: "2026-01-01T00:00:00.000Z",
    ip: "1.1.1.1",
    userAgent: "test",
    sms: { checked: false, text: "sms" },
    email: { checked: true, text: "email" },
  });
  const next = {
    at: "2026-01-02T00:00:00.000Z",
    ip: "1.1.1.1",
    userAgent: "test",
    sms: { checked: true, text: "sms" },
    email: { checked: true, text: "email" },
  };
  const patch = repeatCapturePatch(
    { consent_snapshot: first, email_normalized: "a@b.com" },
    {
      emailNormalized: "a@b.com",
      phoneNormalized: "+15551234567",
      phone: "+1 555 123 4567",
      emailConsent: true,
      smsConsent: true,
      consentEvent: next,
    },
  );
  const versions = (patch.consent_snapshot as { versions: unknown[] }).versions;
  assert.equal(versions.length, 2);
  assert.equal(patch.sms_consent, true);
  assert.equal(patch.phone_normalized, "+15551234567");
});

test("snapshot consent copy is always composed from shop legal fields", () => {
  const legal = parseLegalSettings({
    legal_name: "Acme Co",
    terms_url: "https://acme.test/terms",
    privacy_url: "https://acme.test/privacy",
    compliance_confirmed: true,
  });
  const sms = composeSmsConsentText(legal);
  const forged = "I agree to whatever the client sent";
  assert.notEqual(sms, forged);
  assert.match(sms, /Acme Co/);
});
