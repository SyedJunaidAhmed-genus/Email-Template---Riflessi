import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhooks.server";
import supabase from "../db.server";

export const loader = () => new Response(null, { status: 405 });

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const current = Array.isArray((payload as { current?: string[] }).current)
      ? (payload as { current: string[] }).current.join(",")
      : null;
    if (!current) return;
    await supabase.from("shopify_sessions").update({ scope: current }).eq("shop", shop);
  });
