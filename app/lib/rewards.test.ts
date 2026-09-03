/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomCrockford, uniqueDiscountCode } from "./crockford.ts";
import { PENDING_CODE_COPY, resolveCaptureCode, unexpired } from "./rewards.ts";

test("unique codes use prefix plus 8 Crockford characters", () => {
  const bytes = Uint8Array.from([0, 1, 31, 32, 10, 11, 12, 13]);
  const code = uniqueDiscountCode("welcome!", bytes);
  assert.match(code, /^WELCOME-[0-9A-HJKMNP-TV-Z]{8}$/);
  assert.equal(randomCrockford(8, bytes).length, 8);
  assert.equal(randomCrockford(8, bytes).includes("I"), false);
  assert.equal(randomCrockford(8, bytes).includes("O"), false);
});

test("returning visitors get their unexpired code", async () => {
  const result = await resolveCaptureCode({
    reward: { kind: "percentage", codeMode: "unique", sharedCode: null },
    existing: { code: "WELCOME-AAAAAAA1", expiresAt: new Date(Date.now() + 86400000).toISOString() },
    nowMs: Date.now(),
    claimPool: async () => {
      throw new Error("must not claim");
    },
    createUnique: async () => {
      throw new Error("must not create");
    },
  });
  assert.equal(result.code, "WELCOME-AAAAAAA1");
  assert.equal(result.pendingCode, false);
});

test("unique capture claims the pool then falls back to pending copy", async () => {
  const pooled = await resolveCaptureCode({
    reward: { kind: "percentage", codeMode: "unique", sharedCode: null },
    existing: null,
    nowMs: Date.now(),
    claimPool: async () => ({ code: "POOL-CODE01" }),
    createUnique: async () => ({ code: "SYNC-CODE01" }),
  });
  assert.equal(pooled.code, "POOL-CODE01");

  const pending = await resolveCaptureCode({
    reward: { kind: "percentage", codeMode: "unique", sharedCode: null },
    existing: null,
    nowMs: Date.now(),
    claimPool: async () => null,
    createUnique: async () => null,
  });
  assert.deepEqual(pending, { code: null, pendingCode: true });
  assert.equal(PENDING_CODE_COPY, "Your code is on its way by email");
});

test("shared mode reuses the saved code", async () => {
  const result = await resolveCaptureCode({
    reward: { kind: "percentage", codeMode: "shared", sharedCode: "WELCOME10" },
    existing: null,
    nowMs: Date.now(),
    claimPool: async () => ({ code: "nope" }),
    createUnique: async () => ({ code: "nope" }),
  });
  assert.equal(result.code, "WELCOME10");
});

test("message-only rewards never invent a code", async () => {
  const result = await resolveCaptureCode({
    reward: { kind: "message_only", codeMode: "shared", sharedCode: "IGNORE" },
    existing: null,
    nowMs: Date.now(),
    claimPool: async () => ({ code: "nope" }),
    createUnique: async () => ({ code: "nope" }),
  });
  assert.deepEqual(result, { code: null, pendingCode: false });
});

test("expired existing codes are not reused", () => {
  assert.equal(unexpired({ code: "X", expiresAt: new Date(Date.now() - 1000).toISOString() }, Date.now()), false);
});
