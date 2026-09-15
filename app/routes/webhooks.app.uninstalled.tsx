import type { ActionFunctionArgs } from "react-router";
import { handleWebhook, markShopUninstalled } from "../lib/webhooks.server";

export const loader = () => new Response(null, { status: 405 });

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop }) => {
    await markShopUninstalled(shop);
  });
