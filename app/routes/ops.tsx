import type { HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { Form, Link, Outlet, useLoaderData } from "react-router";
import { readOpsSession, rejectMerchantWithoutOps, requireOpsSession } from "../lib/ops-auth.server";

export const meta: MetaFunction = () => [
  { name: "robots", content: "noindex, nofollow" },
];

export const headers: HeadersFunction = () => ({
  "X-Robots-Tag": "noindex, nofollow",
});

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  if (url.pathname === "/ops/login") {
    rejectMerchantWithoutOps(request);
    return { actor: readOpsSession(request)?.email ?? null };
  }
  const session = requireOpsSession(request);
  return { actor: session.email };
};

export default function OpsLayout() {
  const { actor } = useLoaderData<typeof loader>();
  return (
    <div style={{ fontFamily: "system-ui, sans-serif", margin: "1.5rem auto", maxWidth: 960 }}>
      {actor ? (
        <header style={{ display: "flex", gap: 16, alignItems: "baseline", marginBottom: 24 }}>
          <strong>Ops</strong>
          <Link to="/ops">Shops</Link>
          <Link to="/ops/global">Global</Link>
          <Link to="/ops/audit">Audit</Link>
          <span style={{ marginLeft: "auto", fontSize: 13 }}>{actor}</span>
          <Form method="post" action="/ops/logout">
            <button type="submit">Log out</button>
          </Form>
        </header>
      ) : null}
      <Outlet />
    </div>
  );
}
