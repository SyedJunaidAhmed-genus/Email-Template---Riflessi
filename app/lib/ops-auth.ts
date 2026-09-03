import { createHmac, timingSafeEqual } from "node:crypto";

/** Operator session helpers. No Shopify OAuth. */

export const OPS_COOKIE = "ep_ops";
const MAX_AGE_SEC = 60 * 60 * 24 * 7;

export type OpsAccess = "ok" | "login" | "forbidden";

export function decideOpsAccess(input: {
  hasOpsSession: boolean;
  looksLikeMerchant: boolean;
}): OpsAccess {
  if (input.hasOpsSession) return "ok";
  if (input.looksLikeMerchant) return "forbidden";
  return "login";
}

export function looksLikeMerchantRequest(request: Request): boolean {
  const url = new URL(request.url);
  if (url.searchParams.has("host") && url.searchParams.has("shop")) return true;
  const cookie = request.headers.get("cookie") || "";
  return /shopify/i.test(cookie);
}

export function parseStaffAllowlist(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isStaffEmail(email: string, allowlist: Set<string>): boolean {
  return allowlist.has(email.trim().toLowerCase());
}

export function passwordsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (!expected || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function signOpsPayload(
  email: string,
  secret: string,
  nowMs = Date.now(),
): string {
  const exp = nowMs + MAX_AGE_SEC * 1000;
  const body = Buffer.from(JSON.stringify({ email, exp }), "utf8").toString("base64url");
  const mac = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function readOpsPayload(
  token: string | undefined,
  secret: string,
  nowMs = Date.now(),
): { email: string } | null {
  if (!token || !secret) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || typeof parsed.exp !== "number" || parsed.exp <= nowMs) return null;
    return { email: parsed.email };
  } catch {
    return null;
  }
}

export function opsCookieHeader(token: string): string {
  return `${OPS_COOKIE}=${token}; Path=/ops; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SEC}`;
}

export function clearOpsCookieHeader(): string {
  return `${OPS_COOKIE}=; Path=/ops; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function readOpsTokenFromCookie(header: string | null): string | undefined {
  if (!header) return undefined;
  const parts = header.split(";");
  for (const part of parts) {
    const [name, ...rest] = part.trim().split("=");
    if (name === OPS_COOKIE) return rest.join("=");
  }
  return undefined;
}
