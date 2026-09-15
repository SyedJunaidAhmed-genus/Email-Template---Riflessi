import { redirect } from "react-router";
import { TtlCache } from "./delivery.ts";
import {
  EDITOR_JWT_TTL_MS,
  editorCookieHeader,
  mintEditorSession,
  readEditorCookie,
  readEditorJwt,
  readEditorSession,
} from "./editor-token.ts";

const usedJti = new TtlCache<true>(EDITOR_JWT_TTL_MS);

export function editorUserIdFromShopify(session: {
  id: string;
  onlineAccessInfo?: { associated_user?: { id?: number | string } };
}): string {
  return String(session.onlineAccessInfo?.associated_user?.id ?? session.id);
}

export async function requireEditorSession(request: Request, variantId: string) {
  const secret = process.env.EDITOR_TOKEN_SECRET || "";
  const url = new URL(request.url);
  const rawJwt = url.searchParams.get("t");
  if (rawJwt) {
    const claims = readEditorJwt(rawJwt, secret);
    if (!claims || usedJti.get(claims.jti)) {
      throw new Response("Unauthorized", { status: 401 });
    }
    if (claims.variantId !== variantId) {
      throw new Response("Forbidden", { status: 403 });
    }
    usedJti.set(claims.jti, true);
    const cookie = mintEditorSession(
      {
        shopId: claims.shopId,
        variantId: claims.variantId,
        userId: claims.userId,
      },
      secret,
    );
    const clean = new URL(request.url);
    clean.searchParams.delete("t");
    clean.searchParams.delete("shop");
    throw redirect(clean.pathname + (clean.searchParams.toString() ? `?${clean.searchParams}` : ""), {
      headers: { "Set-Cookie": editorCookieHeader(cookie) },
    });
  }
  const session = readEditorSession(readEditorCookie(request.headers.get("cookie")), secret);
  if (session && session.variantId === variantId) {
    return session;
  }
  const { requireShop } = await import("./require-shop.server");
  try {
    const { shop, session: shopifySession } = await requireShop(request);
    return {
      shopId: shop.id,
      variantId,
      userId: editorUserIdFromShopify(shopifySession),
    };
  } catch (error) {
    if (error instanceof Response) throw error;
    throw new Response("Unauthorized", { status: 401 });
  }
}
