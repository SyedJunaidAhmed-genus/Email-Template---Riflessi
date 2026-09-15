/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  editorAppOrigin,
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

test("open URL is absolute /editor/:id?t= and shop is never used as auth", () => {
  const url = editorUrl("https://app.example", "var-1", "abc.def.ghi");
  assert.equal(url.startsWith("https://app.example/editor/var-1?"), true);
  assert.match(url, /[?&]t=/);
  assert.equal(url.includes("shop="), false);
  assert.equal(editorAppOrigin("https://app.example/", "http://localhost:3000"), "https://app.example");
  assert.equal(editorAppOrigin(undefined, "https://app.example"), "https://app.example");
  assert.equal(shopQueryIsNotAuth(new URL("https://app.example/editor/x?shop=a.myshopify.com")), true);
  assert.equal(shopQueryIsNotAuth(new URL("https://app.example/editor/x?t=jwt")), false);
});

test("campaign openEditor mints an absolute URL and opens it in a new tab", () => {
  const route = readFileSync(new URL("../routes/app.campaigns.$id.tsx", import.meta.url), "utf8");
  const opener = readFileSync(new URL("./open-editor-window.ts", import.meta.url), "utf8");
  const auth = readFileSync(new URL("./editor-auth.server.ts", import.meta.url), "utf8");
  assert.match(route, /editorAppOrigin\(/);
  assert.match(route, /SHOPIFY_APP_URL/);
  assert.match(route, /openUnpatchedWindow\("about:blank"\)/);
  assert.match(route, /popup\.location\.replace\(url\)/);
  assert.match(opener, /allow-popups-to-escape-sandbox/);
  assert.match(auth, /requireShop/);
});

test("starter editor document validates", async () => {
  const { validatePopupDocument } = await import("@email-popup/schema");
  const { starterPopupDocument } = await import("./editor-document.ts");
  const result = validatePopupDocument(starterPopupDocument("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", "Classic email"));
  assert.equal(result.ok, true);
});
