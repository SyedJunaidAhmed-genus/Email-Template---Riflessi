import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { requireOpsSession } from "../lib/ops-auth.server";
import { listOpsShops, opsSetShopDisabled, opsSetShopPin } from "../lib/ops.server";
import { requireOpsReason, shopDisabledTooLong } from "../lib/ops";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  requireOpsSession(request);
  const url = new URL(request.url);
  const q = url.searchParams.get("q") || "";
  const shops = await listOpsShops(q);
  return { q, shops, now: Date.now() };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const session = requireOpsSession(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  const shopId = String(form.get("shopId") || "");
  const reason = requireOpsReason(String(form.get("reason") || ""));
  if (intent === "disable") {
    if (!reason) return { error: "Reason is required" };
    await opsSetShopDisabled({ actor: session.email, shopId, disabled: true, reason });
  } else if (intent === "enable") {
    if (!reason) return { error: "Reason is required" };
    await opsSetShopDisabled({
      actor: session.email,
      shopId,
      disabled: false,
      reason,
    });
  } else if (intent === "pin") {
    const pinned = String(form.get("pinnedAppVersion") || "").trim();
    await opsSetShopPin({
      actor: session.email,
      shopId,
      pinnedAppVersion: pinned || null,
    });
  }
  return { ok: true };
};

export default function OpsShops() {
  const { q, shops, now } = useLoaderData<typeof loader>();
  const data = useActionData<typeof action>();
  const stale = shops.filter((shop) => shopDisabledTooLong(shop, now));
  return (
    <div>
      <h1>Shops</h1>
      {data && "error" in data && data.error ? <p>{data.error}</p> : null}
      {stale.length > 0 ? (
        <p>
          {stale.length} shop{stale.length === 1 ? "" : "s"} disabled more than 24 hours.
          Tell a person; do not auto-message the merchant.
        </p>
      ) : null}
      <Form method="get">
        <input name="q" defaultValue={q} placeholder="Search domain" />
        <button type="submit">Search</button>
      </Form>
      <table>
        <thead>
          <tr>
            <th>Shop</th>
            <th>State</th>
            <th>Pin</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {shops.map((shop) => (
            <tr key={shop.id}>
              <td>
                {shop.shop_domain}
                {shop.name ? <div>{shop.name}</div> : null}
              </td>
              <td>
                {shop.popups_disabled ? "disabled" : "live"}
                {shop.popups_disabled_reason ? <div>{shop.popups_disabled_reason}</div> : null}
              </td>
              <td>
                <Form method="post">
                  <input type="hidden" name="shopId" value={shop.id} />
                  <input type="hidden" name="intent" value="pin" />
                  <input
                    name="pinnedAppVersion"
                    defaultValue={shop.pinned_app_version ?? ""}
                    placeholder="app.js version"
                  />
                  <button type="submit">Pin</button>
                </Form>
              </td>
              <td>
                <Form method="post">
                  <input type="hidden" name="shopId" value={shop.id} />
                  <input
                    type="hidden"
                    name="intent"
                    value={shop.popups_disabled ? "enable" : "disable"}
                  />
                  <input name="reason" placeholder="Reason" required />
                  <button type="submit">{shop.popups_disabled ? "Enable" : "Disable"}</button>
                </Form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
