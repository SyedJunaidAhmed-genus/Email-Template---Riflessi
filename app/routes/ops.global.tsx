import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { requireOpsSession } from "../lib/ops-auth.server";
import { requireOpsReason } from "../lib/ops";
import { getKillSwitch, opsSetGlobal, opsSetGlobalPin } from "../lib/ops.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  requireOpsSession(request);
  return { row: await getKillSwitch() };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const session = requireOpsSession(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  if (intent === "disable") {
    const confirm = String(form.get("confirm") || "");
    const reason = requireOpsReason(String(form.get("reason") || ""));
    if (confirm !== "DISABLE") return { error: "Type DISABLE to confirm" };
    if (!reason) return { error: "Reason is required" };
    await opsSetGlobal({ actor: session.email, disabled: true, reason });
  } else if (intent === "enable") {
    const reason = requireOpsReason(String(form.get("reason") || ""));
    if (!reason) return { error: "Reason is required" };
    await opsSetGlobal({ actor: session.email, disabled: false, reason });
  } else if (intent === "pin") {
    const pinned = String(form.get("pinnedAppVersion") || "").trim();
    await opsSetGlobalPin({ actor: session.email, pinnedAppVersion: pinned || null });
  }
  return { ok: true };
};

export default function OpsGlobal() {
  const { row } = useLoaderData<typeof loader>();
  const data = useActionData<typeof action>();
  return (
    <div>
      <h1>Global</h1>
      <p>Status: {row.global_disabled ? "disabled for every shop" : "live"}</p>
      {row.reason ? <p>Reason: {row.reason}</p> : null}
      {data && "error" in data && data.error ? <p>{data.error}</p> : null}
      {row.global_disabled ? (
        <Form method="post">
          <input type="hidden" name="intent" value="enable" />
          <input name="reason" placeholder="Reason" required />
          <button type="submit">Enable globally</button>
        </Form>
      ) : (
        <Form method="post">
          <input type="hidden" name="intent" value="disable" />
          <p>
            <label>
              Type DISABLE
              <br />
              <input name="confirm" autoComplete="off" />
            </label>
          </p>
          <p>
            <label>
              Reason
              <br />
              <input name="reason" required />
            </label>
          </p>
          <button type="submit">Disable all shops</button>
        </Form>
      )}
      <h2>Version pin</h2>
      <Form method="post">
        <input type="hidden" name="intent" value="pin" />
        <input
          name="pinnedAppVersion"
          defaultValue={row.pinned_app_version ?? ""}
          placeholder="app.js version"
        />
        <button type="submit">Save pin</button>
      </Form>
    </div>
  );
}
