import { uniqueDiscountCode } from "./crockford";
import type { RewardRecord } from "./rewards";
import { SYNC_CREATE_TIMEOUT_MS } from "./rewards";

const BASIC_CREATE = `#graphql
  mutation EmailPopupDiscountCodeBasicCreate($basicCodeDiscount: DiscountCodeBasicInput!) {
    discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {
      codeDiscountNode { id }
      userErrors { field message }
    }
  }
`;

const FREE_SHIPPING_CREATE = `#graphql
  mutation EmailPopupDiscountCodeFreeShippingCreate($freeShippingCodeDiscount: DiscountCodeFreeShippingInput!) {
    discountCodeFreeShippingCreate(freeShippingCodeDiscount: $freeShippingCodeDiscount) {
      codeDiscountNode { id }
      userErrors { field message }
    }
  }
`;

type AdminGraphql = {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
};

function endsAt(hours: number | null): string | undefined {
  if (hours == null || hours <= 0) return undefined;
  return new Date(Date.now() + hours * 3600_000).toISOString();
}

function customerGets(reward: RewardRecord, currency: string) {
  if (reward.kind === "fixed_amount") {
    return {
      value: {
        discountAmount: {
          amount: String(reward.value ?? 0),
          currencyCode: (reward.currencyCode || currency).toUpperCase(),
        },
      },
      items: { all: true },
    };
  }
  return {
    value: { percentage: Number(reward.value ?? 0) },
    items: { all: true },
  };
}

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function createShopifyDiscountCode(input: {
  admin: AdminGraphql;
  reward: RewardRecord;
  code: string;
  currency: string;
  unique: boolean;
  timeoutMs?: number;
}): Promise<{ id: string } | null> {
  const run = async () => {
    if (input.reward.kind === "message_only") return null;
    const common = {
      title: `${input.reward.name} ${input.code}`.slice(0, 80),
      code: input.code,
      startsAt: new Date().toISOString(),
      endsAt: endsAt(input.reward.expiresAfterHours),
      appliesOncePerCustomer: input.unique,
      customerSelection: { all: true },
      combinesWith: {
        orderDiscounts: false,
        productDiscounts: false,
        shippingDiscounts: true,
      },
      ...(input.unique ? { usageLimit: 1 } : {}),
    };
    const response =
      input.reward.kind === "free_shipping"
        ? await input.admin.graphql(FREE_SHIPPING_CREATE, {
            variables: {
              freeShippingCodeDiscount: {
                ...common,
                destination: { all: true },
              },
            },
          })
        : await input.admin.graphql(BASIC_CREATE, {
            variables: {
              basicCodeDiscount: {
                ...common,
                customerGets: customerGets(input.reward, input.currency),
              },
            },
          });
    const json = (await response.json()) as {
      data?: {
        discountCodeBasicCreate?: { codeDiscountNode?: { id: string } | null; userErrors?: Array<{ message: string }> };
        discountCodeFreeShippingCreate?: {
          codeDiscountNode?: { id: string } | null;
          userErrors?: Array<{ message: string }>;
        };
      };
    };
    const payload = json.data?.discountCodeBasicCreate || json.data?.discountCodeFreeShippingCreate;
    const id = payload?.codeDiscountNode?.id;
    if (!id) return null;
    return { id };
  };
  try {
    return await withTimeout(run(), input.timeoutMs ?? 20_000);
  } catch {
    return null;
  }
}

export async function mintUniqueShopifyCode(input: {
  admin: AdminGraphql;
  reward: RewardRecord;
  currency: string;
  timeoutMs?: number;
}): Promise<{ code: string; shopifyDiscountId: string | null } | null> {
  const code = uniqueDiscountCode(input.reward.codePrefix);
  const created = await createShopifyDiscountCode({
    ...input,
    code,
    unique: true,
    timeoutMs: input.timeoutMs ?? SYNC_CREATE_TIMEOUT_MS,
  });
  if (!created) return null;
  return { code, shopifyDiscountId: created.id };
}

const DISCOUNT_DELETE = `#graphql
  mutation EmailPopupDiscountCodeDelete($id: ID!) {
    discountCodeDelete(id: $id) {
      deletedCodeDiscountId
      userErrors { field message }
    }
  }
`;

export async function deleteShopifyDiscountCode(
  admin: AdminGraphql,
  discountId: string,
): Promise<boolean> {
  const response = await admin.graphql(DISCOUNT_DELETE, { variables: { id: discountId } });
  const json = (await response.json()) as {
    data?: {
      discountCodeDelete?: {
        deletedCodeDiscountId?: string | null;
        userErrors?: Array<{ message: string }>;
      };
    };
  };
  const payload = json.data?.discountCodeDelete;
  if (payload?.deletedCodeDiscountId) return true;
  const message = (payload?.userErrors ?? []).map((error) => error.message).join(" ").toLowerCase();
  if (response.status === 404 || /not found|already deleted|does not exist/.test(message)) return true;
  if ((payload?.userErrors ?? []).length) return false;
  return response.ok;
}
