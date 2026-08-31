export type TargetingRule =
  | { op: "path_matches"; pattern: string }
  | { op: "page_type"; is: string }
  | { op: "referrer_domain"; is: string }
  | { op: "utm"; key: string; value: string }
  | { op: "country"; in: string[] }
  | { op: "cart_total"; comparator: "gte" | "lte"; amount: number }
  | { op: "time_window"; startHour: number; endHour: number }
  | { op: "logged_in" };

export type Targeting =
  | { op: "and"; all: TargetingRule[] }
  | { op: "or"; any: TargetingRule[] };

export const TARGETING_OPS: TargetingRule["op"][] = [
  "path_matches",
  "page_type",
  "referrer_domain",
  "utm",
  "country",
  "cart_total",
  "time_window",
  "logged_in",
];

export const TARGETING_LABELS: Record<TargetingRule["op"], string> = {
  path_matches: "Path matches",
  page_type: "Page type",
  referrer_domain: "Referrer domain",
  utm: "UTM",
  country: "Country",
  cart_total: "Cart total",
  time_window: "Time window",
  logged_in: "Logged in",
};

export function defaultTargetingRule(op: TargetingRule["op"]): TargetingRule {
  switch (op) {
    case "path_matches":
      return { op, pattern: "/*" };
    case "page_type":
      return { op, is: "product" };
    case "referrer_domain":
      return { op, is: "" };
    case "utm":
      return { op, key: "utm_source", value: "" };
    case "country":
      return { op, in: ["US"] };
    case "cart_total":
      return { op, comparator: "gte", amount: 0 };
    case "time_window":
      return { op, startHour: 0, endHour: 23 };
    default:
      return { op: "logged_in" };
  }
}

export function defaultTargeting(): Targeting {
  return { op: "and", all: [] };
}

function asRule(raw: unknown): TargetingRule | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  switch (row.op) {
    case "path_matches":
      return { op: "path_matches", pattern: String(row.pattern || "") };
    case "page_type":
      return { op: "page_type", is: String(row.is || "") };
    case "referrer_domain":
      return { op: "referrer_domain", is: String(row.is || "") };
    case "utm":
      return { op: "utm", key: String(row.key || ""), value: String(row.value || "") };
    case "country": {
      const list = Array.isArray(row.in) ? row.in.map((item) => String(item).toUpperCase()) : [];
      return { op: "country", in: list };
    }
    case "cart_total":
      return {
        op: "cart_total",
        comparator: row.comparator === "lte" ? "lte" : "gte",
        amount: Number(row.amount) || 0,
      };
    case "time_window":
      return {
        op: "time_window",
        startHour: Math.min(23, Math.max(0, Number(row.startHour) || 0)),
        endHour: Math.min(23, Math.max(0, Number(row.endHour) || 23)),
      };
    case "logged_in":
      return { op: "logged_in" };
    default:
      return null;
  }
}

export function parseTargeting(raw: unknown): Targeting {
  if (!raw || typeof raw !== "object") return defaultTargeting();
  const row = raw as Record<string, unknown>;
  if (row.op === "or") {
    const any = Array.isArray(row.any) ? row.any.map(asRule).filter((item): item is TargetingRule => Boolean(item)) : [];
    return { op: "or", any };
  }
  if (row.op === "and") {
    const all = Array.isArray(row.all) ? row.all.map(asRule).filter((item): item is TargetingRule => Boolean(item)) : [];
    return { op: "and", all };
  }
  const one = asRule(raw);
  return one ? { op: "and", all: [one] } : defaultTargeting();
}

export function globMatch(path: string, pattern: string): boolean {
  if (!pattern) return false;
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`).test(path);
}

export function hourInZone(ms: number, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: timeZone || "UTC",
    }).formatToParts(new Date(ms));
    return Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  } catch {
    return new Date(ms).getUTCHours();
  }
}

export type TargetingContext = {
  path: string;
  pageType: string;
  referrerDomain: string;
  search: string;
  country: string;
  cartTotal: number | null;
  hour: number;
  loggedIn: boolean;
};

export function ruleMatches(rule: TargetingRule, ctx: TargetingContext): boolean {
  switch (rule.op) {
    case "path_matches":
      return globMatch(ctx.path, rule.pattern);
    case "page_type":
      return ctx.pageType.toLowerCase() === rule.is.toLowerCase();
    case "referrer_domain":
      return ctx.referrerDomain === rule.is || ctx.referrerDomain.endsWith(`.${rule.is}`);
    case "utm": {
      const params = new URLSearchParams(ctx.search.startsWith("?") ? ctx.search.slice(1) : ctx.search);
      return params.get(rule.key) === rule.value;
    }
    case "country":
      return rule.in.includes(ctx.country.toUpperCase());
    case "cart_total":
      if (ctx.cartTotal == null) return false;
      return rule.comparator === "lte" ? ctx.cartTotal <= rule.amount : ctx.cartTotal >= rule.amount;
    case "time_window":
      if (rule.startHour <= rule.endHour) {
        return ctx.hour >= rule.startHour && ctx.hour <= rule.endHour;
      }
      return ctx.hour >= rule.startHour || ctx.hour <= rule.endHour;
    case "logged_in":
      return ctx.loggedIn;
    default:
      return false;
  }
}

/** Empty all/any lists match (no restriction). Fail closed if evaluation throws. */
export function matchesTargeting(targeting: Targeting, ctx: TargetingContext): boolean {
  if (targeting.op === "or") {
    if (!targeting.any.length) return true;
    return targeting.any.some((rule) => ruleMatches(rule, ctx));
  }
  if (!targeting.all.length) return true;
  return targeting.all.every((rule) => ruleMatches(rule, ctx));
}

export function targetingAllowsShow(raw: unknown, ctx: TargetingContext): boolean {
  try {
    return matchesTargeting(parseTargeting(raw), ctx);
  } catch {
    return false;
  }
}

export function targetingNeedsCart(raw: unknown): boolean {
  try {
    const targeting = parseTargeting(raw);
    const rules = targeting.op === "or" ? targeting.any : targeting.all;
    return rules.some((rule) => rule.op === "cart_total");
  } catch {
    return false;
  }
}
