import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { clearOpsCookieHeader } from "../lib/ops-auth";
import { rejectMerchantWithoutOps } from "../lib/ops-auth.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  rejectMerchantWithoutOps(request);
  return redirect("/ops/login", {
    headers: { "Set-Cookie": clearOpsCookieHeader() },
  });
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  rejectMerchantWithoutOps(request);
  return redirect("/ops/login");
};
