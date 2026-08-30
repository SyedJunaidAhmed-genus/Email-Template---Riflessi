/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const { decryptSecret, encryptSecret, isEncryptedSecret } = await import(
  "./crypto.server.ts"
);

test("encryptSecret stores iv:ciphertext:tag and round-trips", () => {
  const stored = encryptSecret("pk_test_klaviyo_key");
  const parts = stored.split(":");
  assert.equal(parts.length, 3);
  assert.equal(Buffer.from(parts[0], "base64").length, 12);
  assert.equal(Buffer.from(parts[2], "base64").length, 16);
  assert.notEqual(stored.includes("pk_test_klaviyo_key"), true);
  assert.equal(decryptSecret(stored), "pk_test_klaviyo_key");
  assert.equal(isEncryptedSecret(stored), true);
});

test("encryptSecret uses a new IV each time", () => {
  const a = encryptSecret("same-plaintext");
  const b = encryptSecret("same-plaintext");
  assert.notEqual(a, b);
  assert.equal(decryptSecret(a), decryptSecret(b));
});

test("isEncryptedSecret rejects plaintext Klaviyo keys", () => {
  assert.equal(isEncryptedSecret("pk_abc123"), false);
  assert.equal(isEncryptedSecret(""), false);
});

test("decryptSecret rejects malformed input", () => {
  assert.throws(() => decryptSecret("pk_abc123"), /Invalid ciphertext format/);
});

test("encryptSecret requires a 32-byte ENCRYPTION_KEY", () => {
  const previous = process.env.ENCRYPTION_KEY;
  delete process.env.ENCRYPTION_KEY;
  assert.throws(() => encryptSecret("pk_test"), /Missing ENCRYPTION_KEY/);
  process.env.ENCRYPTION_KEY = Buffer.alloc(16, 1).toString("base64");
  assert.throws(() => encryptSecret("pk_test"), /32-byte base64/);
  process.env.ENCRYPTION_KEY = previous;
});

