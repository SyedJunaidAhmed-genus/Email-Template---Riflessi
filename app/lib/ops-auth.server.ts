import { redirect } from "react-router";
import {
  decideOpsAccess,
  looksLikeMerchantRequest,
  readOpsPayload,
  readOpsTokenFromCookie,
} from "./ops-auth.ts";

export type OpsSession = { email: string };

export function readOpsSession(request: Request): OpsSession | null {
  const secret = process.env.OPS_SESSION_SECRET || "";
  const token = readOpsTokenFromCookie(request.headers.get("cookie"));
  return readOpsPayload(token, secret);
}

/** Merchant Shopify sessions never see /ops, including login. */
export function rejectMerchantWithoutOps(request: Request): void {
  if (looksLikeMerchantRequest(request) && !readOpsSession(request)) {
    throw new Response("Forbidden", { status: 403 });
  }
}

export function requireOpsSession(request: Request): OpsSession {
  const session = readOpsSession(request);
  const decision = decideOpsAccess({
    hasOpsSession: Boolean(session),
    looksLikeMerchant: looksLikeMerchantRequest(request),
  });
  if (decision === "forbidden") {
    throw new Response("Forbidden", { status: 403 });
  }
  if (decision === "login" || !session) {
    throw redirect("/ops/login");
  }
  return session;
}
