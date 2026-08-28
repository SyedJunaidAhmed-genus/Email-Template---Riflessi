import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhooks.server";
import { handleAppSubscriptionUpdate } from "../lib/subscription-webhook.server";

export const loader = () => new Response(null, { status: 405 });

export const action = async ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, topic, payload }) => {
    if (topic !== "APP_SUBSCRIPTIONS_UPDATE") return;
    await handleAppSubscriptionUpdate(shop, payload);
  });
