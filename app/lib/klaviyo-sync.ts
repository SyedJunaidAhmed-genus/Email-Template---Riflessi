export const KLAVIYO_LIST_HELP =
  "Choose the lists to send contacts to. If you leave a list blank, no consent will be given to that channel.";

export const KLAVIYO_RECONNECT_ERROR = "Klaviyo authorization expired. Reconnect Klaviyo.";

export const KLAVIYO_RETRY_ERROR =
  "A signup didn't reach Klaviyo. We'll retry it automatically.";

export const KLAVIYO_RETRY_COOLDOWN_MS = 15 * 60 * 1000;

/** Merchant-facing sync banner. Raw Klaviyo JSON stays off the integrations page. */
export function klaviyoMerchantSyncError(message: string): string {
  const text = message.replace(/\s+/g, " ").trim();
  if (!text) return KLAVIYO_RETRY_ERROR;
  if (/authorization expired|reconnect klaviyo|invalid_grant/i.test(text)) {
    return KLAVIYO_RECONNECT_ERROR;
  }
  if (text === KLAVIYO_RETRY_ERROR) return text;
  if (text.includes("{") || /failed \(\d+\)/.test(text) || text.length > 180) {
    return KLAVIYO_RETRY_ERROR;
  }
  return text;
}

export function shouldQueueKlaviyoRetry(input: {
  connected: boolean;
  lastError: string | null;
  errorSubscribers: number;
  flushQueued: boolean;
  lastFlushFinishedAt: string | null;
  now?: number;
  cooldownMs?: number;
}): boolean {
  if (!input.connected || input.flushQueued) return false;
  if (input.errorSubscribers <= 0 && !input.lastError) return false;
  const finished = input.lastFlushFinishedAt ? Date.parse(input.lastFlushFinishedAt) : Number.NaN;
  const cooldown = input.cooldownMs ?? KLAVIYO_RETRY_COOLDOWN_MS;
  if (!Number.isNaN(finished) && (input.now ?? Date.now()) - finished < cooldown) return false;
  return true;
}

export const KLAVIYO_SIGNUP_EVENT = "Email Popup Signup";

export type KlaviyoListBinding = {
  emailListId: string | null;
  smsListId: string | null;
};

function nonempty(value: string | null | undefined): string | null {
  const trimmed = String(value || "").trim();
  return trimmed || null;
}

/** Variant override (including explicit empty) wins; omitted fields fall through to the shop. */
export function resolveKlaviyoLists(input: {
  variant?: { emailListId?: string | null; smsListId?: string | null } | null;
  shop: { emailListId?: string | null; smsListId?: string | null; listId?: string | null };
}): KlaviyoListBinding {
  const shopEmail = nonempty(input.shop.emailListId) || nonempty(input.shop.listId);
  const shopSms = nonempty(input.shop.smsListId);
  const variant = input.variant;
  return {
    emailListId:
      variant && "emailListId" in variant ? nonempty(variant.emailListId) : shopEmail,
    smsListId: variant && "smsListId" in variant ? nonempty(variant.smsListId) : shopSms,
  };
}

export function klaviyoProfileProperties(input: {
  campaign?: string | null;
  variant?: string | null;
  game?: string | null;
  rewardCode?: string | null;
  answers?: Record<string, unknown> | null;
}): Record<string, string> {
  const properties: Record<string, string> = {};
  if (input.campaign) properties.ep_campaign = String(input.campaign);
  if (input.variant) properties.ep_variant = String(input.variant);
  if (input.game) properties.ep_game = String(input.game);
  if (input.rewardCode) properties.ep_reward_code = String(input.rewardCode);
  const answers = input.answers && typeof input.answers === "object" ? input.answers : {};
  for (const [key, value] of Object.entries(answers)) {
    if (value == null || value === "") continue;
    const slug = String(key).replace(/[^A-Za-z0-9_]/g, "_");
    if (!slug) continue;
    properties[`ep_answer_${slug}`] = String(value);
  }
  return properties;
}

export function signupEventProperties(input: {
  campaign?: string | null;
  variant?: string | null;
  game?: string | null;
  reward?: string | null;
}): Record<string, string | null> {
  return {
    campaign: input.campaign ?? null,
    variant: input.variant ?? null,
    game: input.game ?? null,
    reward: input.reward ?? null,
  };
}

export function klaviyoSubscribeProfile(input: {
  email: string | null;
  phone: string | null;
  subscriptions: Record<string, unknown>;
}): { type: "profile"; attributes: Record<string, unknown> } {
  return {
    type: "profile",
    attributes: {
      ...(input.email ? { email: input.email } : {}),
      ...(input.phone ? { phone_number: input.phone } : {}),
      subscriptions: input.subscriptions,
    },
  };
}

export function klaviyoProfileImportAttributes(input: {
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  properties: Record<string, string>;
}): Record<string, unknown> | null {
  if (!input.email && !input.phone) return null;
  return {
    ...(input.email ? { email: input.email } : {}),
    ...(input.phone ? { phone_number: input.phone } : {}),
    ...(input.firstName ? { first_name: input.firstName } : {}),
    ...(input.lastName ? { last_name: input.lastName } : {}),
    ...(Object.keys(input.properties).length > 0 ? { properties: input.properties } : {}),
  };
}

export function shouldSubscribeEmail(input: {
  email: string | null;
  emailConsent: boolean;
  emailListId: string | null;
}): boolean {
  return Boolean(input.email && input.emailConsent && input.emailListId);
}

export function shouldSubscribeSms(input: {
  phone: string | null;
  smsConsent: boolean;
  smsListId: string | null;
}): boolean {
  return Boolean(input.phone && input.smsConsent && input.smsListId);
}
