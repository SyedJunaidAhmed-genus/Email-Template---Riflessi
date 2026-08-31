import type { LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { requireOpsSession } from "../lib/ops-auth.server";
import { listOpsAudit } from "../lib/ops.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  requireOpsSession(request);
  const url = new URL(request.url);
  const shopId = url.searchParams.get("shop") || "";
  const actor = url.searchParams.get("actor") || "";
  const rows = await listOpsAudit({
    shopId: shopId || undefined,
    actor: actor || undefined,
  });
  return { shopId, actor, rows };
};

export default function OpsAudit() {
  const { shopId, actor, rows } = useLoaderData<typeof loader>();
  return (
    <div>
      <h1>Audit</h1>
      <Form method="get">
        <input name="shop" defaultValue={shopId} placeholder="shop id" />
        <input name="actor" defaultValue={actor} placeholder="actor email" />
        <button type="submit">Filter</button>
      </Form>
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Actor</th>
            <th>Action</th>
            <th>Shop</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.created_at}</td>
              <td>{row.actor}</td>
              <td>{row.action}</td>
              <td>{row.shop_id ?? ""}</td>
              <td>{row.reason ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
