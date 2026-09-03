/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  editorUrl,
  mintEditorJwt,
  mintEditorSession,
  readEditorJwt,
  readEditorSession,
  shopQueryIsNotAuth,
} from "./editor-token.ts";

const secret = "editor-secret-for-tests";

test("editor JWT round-trips and expires", () => {
  const now = 1_000;
  const { token, jti } = mintEditorJwt(
    { shopId: "shop", variantId: "var", userId: "1" },
    secret,
    now,
  );
  const read = readEditorJwt(token, secret, now);
  assert.equal(read?.jti, jti);
  assert.equal(read?.variantId, "var");
  assert.equal(readEditorJwt(token, "other", now), null);
  assert.equal(readEditorJwt(token, secret, now + 16 * 60 * 1000), null);
});

test("editor session cookie lasts 8 hours and is bound to the variant", () => {
  const now = 1_000;
  const token = mintEditorSession(
    { shopId: "shop", variantId: "var", userId: "1" },
    secret,
    now,
  );
  assert.deepEqual(readEditorSession(token, secret, now), {
    shopId: "shop",
    variantId: "var",
    userId: "1",
  });
  assert.equal(readEditorSession(token, secret, now + 9 * 60 * 60 * 1000), null);
});

test("open URL is /editor/:id?t= and shop is never used as auth", () => {
  const url = editorUrl("https://app.example", "var-1", "abc.def.ghi");
  assert.equal(url.startsWith("/editor/var-1?"), true);
  assert.match(url, /[?&]t=/);
  assert.equal(url.includes("shop="), false);
  assert.equal(shopQueryIsNotAuth(new URL("https://app.example/editor/x?shop=a.myshopify.com")), true);
  assert.equal(shopQueryIsNotAuth(new URL("https://app.example/editor/x?t=jwt")), false);
});

test("starter editor document validates", async () => {
  const { validatePopupDocument } = await import("@email-popup/schema");
  const { starterPopupDocument } = await import("./editor-document.ts");
  const result = validatePopupDocument(starterPopupDocument("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", "Classic email"));
  assert.equal(result.ok, true);
});
