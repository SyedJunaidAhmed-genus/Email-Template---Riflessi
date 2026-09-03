import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { Form, redirect, useActionData } from "react-router";
import {
  isStaffEmail,
  opsCookieHeader,
  parseStaffAllowlist,
  passwordsMatch,
  signOpsPayload,
} from "../lib/ops-auth";
import { readOpsSession, rejectMerchantWithoutOps } from "../lib/ops-auth.server";

export const meta: MetaFunction = () => [
  { name: "robots", content: "noindex, nofollow" },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  rejectMerchantWithoutOps(request);
  if (readOpsSession(request)) throw redirect("/ops");
  return null;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  rejectMerchantWithoutOps(request);
  const form = await request.formData();
  const email = String(form.get("email") || "");
  const password = String(form.get("password") || "");
  const allow = parseStaffAllowlist(process.env.OPS_STAFF_EMAILS);
  const secret = process.env.OPS_SESSION_SECRET || "";
  const expected = process.env.OPS_PASSWORD || "";
  if (!secret || !isStaffEmail(email, allow) || !passwordsMatch(password, expected)) {
    return { error: "Invalid credentials" };
  }
  const token = signOpsPayload(email.trim().toLowerCase(), secret);
  return redirect("/ops", {
    headers: { "Set-Cookie": opsCookieHeader(token) },
  });
};

export default function OpsLogin() {
  const data = useActionData<typeof action>();
  return (
    <div style={{ fontFamily: "system-ui, sans-serif", margin: "4rem auto", maxWidth: 360 }}>
      <h1>Ops</h1>
      <Form method="post">
        <p>
          <label>
            Email
            <br />
            <input name="email" type="email" autoComplete="username" required />
          </label>
        </p>
        <p>
          <label>
            Password
            <br />
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </p>
        {data?.error ? <p>{data.error}</p> : null}
        <button type="submit">Sign in</button>
      </Form>
    </div>
  );
}
