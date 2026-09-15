import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/** Editor JWT + cookie (SPEC 2.2). Never authorize with a shop query param. */

export const EDITOR_COOKIE = "ep_editor";
export const EDITOR_JWT_TTL_MS = 15 * 60 * 1000;
export const EDITOR_COOKIE_TTL_SEC = 8 * 60 * 60;

export type EditorClaims = {
  shopId: string;
  variantId: string;
  userId: string;
  jti: string;
  exp: number;
};

function b64urlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function sign(input: string, secret: string): string {
  return createHmac("sha256", secret).update(input).digest("base64url");
}

function macEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function mintEditorJwt(
  input: { shopId: string; variantId: string; userId: string; jti?: string },
  secret: string,
  nowMs = Date.now(),
): { token: string; jti: string; exp: number } {
  const jti = input.jti || randomUUID();
  const exp = nowMs + EDITOR_JWT_TTL_MS;
  const header = b64urlJson({ alg: "HS256", typ: "JWT" });
  const payload = b64urlJson({
    shopId: input.shopId,
    variantId: input.variantId,
    userId: input.userId,
    jti,
    exp,
  });
  const body = `${header}.${payload}`;
  return { token: `${body}.${sign(body, secret)}`, jti, exp };
}

export function readEditorJwt(
  token: string | undefined,
  secret: string,
  nowMs = Date.now(),
): EditorClaims | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const body = `${parts[0]}.${parts[1]}`;
  if (!macEqual(parts[2], sign(body, secret))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Partial<EditorClaims>;
    if (
      !parsed.shopId ||
      !parsed.variantId ||
      !parsed.userId ||
      !parsed.jti ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= nowMs
    ) {
      return null;
    }
    return {
      shopId: parsed.shopId,
      variantId: parsed.variantId,
      userId: parsed.userId,
      jti: parsed.jti,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function mintEditorSession(
  input: { shopId: string; variantId: string; userId: string },
  secret: string,
  nowMs = Date.now(),
): string {
  const exp = nowMs + EDITOR_COOKIE_TTL_SEC * 1000;
  const body = b64urlJson({ ...input, exp });
  return `${body}.${sign(body, secret)}`;
}

export function readEditorSession(
  token: string | undefined,
  secret: string,
  nowMs = Date.now(),
): { shopId: string; variantId: string; userId: string } | null {
  if (!token || !secret) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  if (!macEqual(mac, sign(body, secret))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      shopId?: string;
      variantId?: string;
      userId?: string;
      exp?: number;
    };
    if (!parsed.shopId || !parsed.variantId || !parsed.userId || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp <= nowMs) return null;
    return { shopId: parsed.shopId, variantId: parsed.variantId, userId: parsed.userId };
  } catch {
    return null;
  }
}

export function editorCookieHeader(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${EDITOR_COOKIE}=${token}; Path=/editor; HttpOnly; SameSite=Lax; Max-Age=${EDITOR_COOKIE_TTL_SEC}${secure}`;
}

export function readEditorCookie(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === EDITOR_COOKIE) return rest.join("=");
  }
  return undefined;
}

export function editorAppOrigin(envUrl: string | undefined, requestOrigin: string): string {
  return (envUrl || requestOrigin).replace(/\/$/, "");
}

/** Absolute /editor/:id?t= so App Bridge treats it as remote, not an in-admin path. */
export function editorUrl(origin: string, variantId: string, jwt: string): string {
  const url = new URL(`/editor/${variantId}`, origin);
  url.searchParams.set("t", jwt);
  return url.toString();
}

export function shopQueryIsNotAuth(url: URL): boolean {
  return url.searchParams.has("shop");
}
