/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mintEditorJwt, mintEditorSession, editorCookieHeader } from "./editor-token.ts";
import { editorUserIdFromShopify, requireEditorSession } from "./editor-auth.server.ts";

const secret = "editor-secret-for-auth-tests";

test("editorUserIdFromShopify prefers the logged-in user id", () => {
  assert.equal(
    editorUserIdFromShopify({
      id: "offline",
      onlineAccessInfo: { associated_user: { id: 42 } },
    }),
    "42",
  );
  assert.equal(editorUserIdFromShopify({ id: "session-1" }), "session-1");
});

test("valid editor JWT sets a cookie and redirects without shop as auth", async () => {
  const previous = process.env.EDITOR_TOKEN_SECRET;
  process.env.EDITOR_TOKEN_SECRET = secret;
  const { token } = mintEditorJwt(
    { shopId: "shop", variantId: "var-1", userId: "1" },
    secret,
  );
  try {
    await requireEditorSession(
      new Request(`https://app.example/editor/var-1?t=${token}&shop=x.myshopify.com`),
      "var-1",
    );
    assert.fail("expected redirect");
  } catch (error) {
    assert.equal(error instanceof Response, true);
    const response = error as Response;
    assert.equal(response.status, 302);
    const location = response.headers.get("Location") || "";
    assert.equal(location.includes("shop="), false);
    assert.equal(location.includes("t="), false);
    assert.match(response.headers.get("Set-Cookie") || "", /ep_editor=/);
  } finally {
    if (previous === undefined) delete process.env.EDITOR_TOKEN_SECRET;
    else process.env.EDITOR_TOKEN_SECRET = previous;
  }
});

test("matching editor cookie authenticates without Shopify", async () => {
  const previous = process.env.EDITOR_TOKEN_SECRET;
  process.env.EDITOR_TOKEN_SECRET = secret;
  const cookie = mintEditorSession(
    { shopId: "shop", variantId: "var-1", userId: "1" },
    secret,
  );
  const session = await requireEditorSession(
    new Request("https://app.example/editor/var-1", {
      headers: { cookie: editorCookieHeader(cookie).split(";")[0] },
    }),
    "var-1",
  );
  assert.deepEqual(session, { shopId: "shop", variantId: "var-1", userId: "1" });
  if (previous === undefined) delete process.env.EDITOR_TOKEN_SECRET;
  else process.env.EDITOR_TOKEN_SECRET = previous;
});
