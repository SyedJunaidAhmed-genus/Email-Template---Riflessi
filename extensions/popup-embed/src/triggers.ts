export type DeviceScope = "all" | "mobile" | "desktop";

export type Trigger =
  | { kind: "time_delay"; seconds: number; devices: DeviceScope }
  | { kind: "scroll_depth"; percent: number; devices: DeviceScope }
  | { kind: "exit_intent"; devices: "desktop" }
  | { kind: "fast_scroll_up"; devices: "mobile"; minVelocity: number }
  | { kind: "idle"; seconds: number; devices: DeviceScope }
  | { kind: "element_click"; selector: string; devices: DeviceScope }
  | { kind: "page_count"; pages: number; devices: DeviceScope }
  | { kind: "cart_value"; comparator: "gte" | "lte"; amount: number; devices: DeviceScope }
  | { kind: "add_to_cart"; devices: DeviceScope }
  | { kind: "custom_event"; eventName: string; devices: DeviceScope };

export const TRIGGER_KINDS: Trigger["kind"][] = [
  "time_delay",
  "scroll_depth",
  "exit_intent",
  "fast_scroll_up",
  "idle",
  "element_click",
  "page_count",
  "cart_value",
  "add_to_cart",
  "custom_event",
];

export const TRIGGER_LABELS: Record<Trigger["kind"], string> = {
  time_delay: "After a delay",
  scroll_depth: "On scroll",
  exit_intent: "Exit intent",
  fast_scroll_up: "Fast scroll up",
  idle: "After idle",
  element_click: "Element click",
  page_count: "Page count",
  cart_value: "Cart value",
  add_to_cart: "Add to cart",
  custom_event: "Custom event",
};

const SCOPES = new Set<DeviceScope>(["all", "mobile", "desktop"]);

function asScope(value: unknown, fallback: DeviceScope): DeviceScope {
  return typeof value === "string" && SCOPES.has(value as DeviceScope)
    ? (value as DeviceScope)
    : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function defaultTrigger(kind: Trigger["kind"]): Trigger {
  switch (kind) {
    case "time_delay":
      return { kind, seconds: 4, devices: "all" };
    case "scroll_depth":
      return { kind, percent: 40, devices: "all" };
    case "exit_intent":
      return { kind, devices: "desktop" };
    case "fast_scroll_up":
      return { kind, devices: "mobile", minVelocity: 900 };
    case "idle":
      return { kind, seconds: 30, devices: "all" };
    case "element_click":
      return { kind, selector: "", devices: "all" };
    case "page_count":
      return { kind, pages: 2, devices: "all" };
    case "cart_value":
      return { kind, comparator: "gte", amount: 50, devices: "all" };
    case "add_to_cart":
      return { kind, devices: "all" };
    default:
      return { kind: "custom_event", eventName: "open", devices: "all" };
  }
}

export function parseTrigger(raw: unknown): Trigger | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const kind = row.kind;
  if (typeof kind !== "string" || !TRIGGER_KINDS.includes(kind as Trigger["kind"])) return null;
  switch (kind) {
    case "time_delay":
      return { kind, seconds: Math.max(0, asNumber(row.seconds, 4)), devices: asScope(row.devices, "all") };
    case "scroll_depth":
      return {
        kind,
        percent: Math.min(100, Math.max(0, asNumber(row.percent, 40))),
        devices: asScope(row.devices, "all"),
      };
    case "exit_intent":
      return { kind, devices: "desktop" };
    case "fast_scroll_up":
      return { kind, devices: "mobile", minVelocity: Math.max(1, asNumber(row.minVelocity, 900)) };
    case "idle":
      return { kind, seconds: Math.max(1, asNumber(row.seconds, 30)), devices: asScope(row.devices, "all") };
    case "element_click":
      return { kind, selector: String(row.selector || "").trim(), devices: asScope(row.devices, "all") };
    case "page_count":
      return { kind, pages: Math.max(1, Math.round(asNumber(row.pages, 2))), devices: asScope(row.devices, "all") };
    case "cart_value":
      return {
        kind,
        comparator: row.comparator === "lte" ? "lte" : "gte",
        amount: Math.max(0, asNumber(row.amount, 50)),
        devices: asScope(row.devices, "all"),
      };
    case "add_to_cart":
      return { kind, devices: asScope(row.devices, "all") };
    case "custom_event":
      return {
        kind,
        eventName: String(row.eventName || "").trim(),
        devices: asScope(row.devices, "all"),
      };
    default:
      return null;
  }
}

export function parseTriggers(raw: unknown): Trigger[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parseTrigger).filter((item): item is Trigger => Boolean(item));
}

export function legacyToTriggers(legacy?: {
  type?: string;
  delayMs?: number;
  scrollPercent?: number;
} | null): Trigger[] {
  if (!legacy) return [];
  if (legacy.type === "exit") return [{ kind: "exit_intent", devices: "desktop" }];
  if (legacy.type === "scroll") {
    return [{ kind: "scroll_depth", percent: Number(legacy.scrollPercent || 40), devices: "all" }];
  }
  return [{ kind: "time_delay", seconds: Math.max(0, Number(legacy.delayMs || 4000) / 1000), devices: "all" }];
}

export function campaignTriggers(input: {
  triggers?: unknown;
  config?: { trigger?: { type?: string; delayMs?: number; scrollPercent?: number } };
}): Trigger[] {
  if (Array.isArray(input.triggers)) return parseTriggers(input.triggers);
  return legacyToTriggers(input.config?.trigger);
}

export function deviceMatches(scope: DeviceScope, device: "mobile" | "desktop"): boolean {
  return scope === "all" || scope === device;
}

export function currentDevice(width = 800): "mobile" | "desktop" {
  return width < 768 ? "mobile" : "desktop";
}

const PAGE_KEY = "__ep_page_count";
const ELEMENT_MATCH_CAP = 80;

export function bumpPageCount(storage: Storage | null): number {
  if (!storage) return 1;
  try {
    const next = Number(storage.getItem(PAGE_KEY) || "0") + 1;
    storage.setItem(PAGE_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}

export function selectorIsSafe(root: ParentNode, selector: string): boolean {
  if (!selector) return false;
  try {
    return root.querySelectorAll(selector).length <= ELEMENT_MATCH_CAP;
  } catch {
    return false;
  }
}

export function cartMeets(total: number, trigger: Extract<Trigger, { kind: "cart_value" }>): boolean {
  return trigger.comparator === "lte" ? total <= trigger.amount : total >= trigger.amount;
}

export function armTriggers(
  triggers: Trigger[],
  show: () => void,
  env: {
    device: "mobile" | "desktop";
    document: Document;
    window: Window;
    pageCount: number;
    fetchCart?: () => Promise<number | null>;
  },
): () => void {
  const cleanups: Array<() => void> = [];
  let fired = false;
  const fire = () => {
    if (fired) return;
    fired = true;
    show();
  };

  for (const trigger of triggers) {
    try {
      if (!deviceMatches(trigger.devices, env.device)) continue;
      if (trigger.kind === "time_delay") {
        const id = env.window.setTimeout(fire, trigger.seconds * 1000);
        cleanups.push(() => env.window.clearTimeout(id));
      } else if (trigger.kind === "scroll_depth") {
        const onScroll = () => {
          const max = env.document.documentElement.scrollHeight - env.window.innerHeight;
          if (max > 0 && env.window.scrollY / max >= trigger.percent / 100) fire();
        };
        env.window.addEventListener("scroll", onScroll, { passive: true });
        cleanups.push(() => env.window.removeEventListener("scroll", onScroll));
      } else if (trigger.kind === "exit_intent") {
        const onOut = (event: MouseEvent) => {
          if (event.clientY <= 0) fire();
        };
        env.document.addEventListener("mouseout", onOut);
        cleanups.push(() => env.document.removeEventListener("mouseout", onOut));
      } else if (trigger.kind === "fast_scroll_up") {
        let lastY = env.window.scrollY;
        let lastT = Date.now();
        let deepest = 0;
        const onScroll = () => {
          const now = Date.now();
          const y = env.window.scrollY;
          const max = env.document.documentElement.scrollHeight - env.window.innerHeight;
          if (max > 0) deepest = Math.max(deepest, y / max);
          const dt = now - lastT;
          if (dt >= 200) {
            const velocity = ((lastY - y) / dt) * 1000;
            if (deepest >= 0.25 && velocity > trigger.minVelocity) fire();
            lastY = y;
            lastT = now;
          }
        };
        env.window.addEventListener("scroll", onScroll, { passive: true });
        cleanups.push(() => env.window.removeEventListener("scroll", onScroll));
      } else if (trigger.kind === "idle") {
        let id = env.window.setTimeout(fire, trigger.seconds * 1000);
        const bump = () => {
          env.window.clearTimeout(id);
          id = env.window.setTimeout(fire, trigger.seconds * 1000);
        };
        env.document.addEventListener("mousemove", bump);
        env.document.addEventListener("keydown", bump);
        env.document.addEventListener("scroll", bump, { passive: true });
        cleanups.push(() => {
          env.window.clearTimeout(id);
          env.document.removeEventListener("mousemove", bump);
          env.document.removeEventListener("keydown", bump);
          env.document.removeEventListener("scroll", bump);
        });
      } else if (trigger.kind === "element_click") {
        if (!selectorIsSafe(env.document, trigger.selector)) continue;
        const onClick = (event: Event) => {
          const target = event.target as Element | null;
          if (target?.closest?.(trigger.selector)) fire();
        };
        env.document.addEventListener("click", onClick);
        cleanups.push(() => env.document.removeEventListener("click", onClick));
      } else if (trigger.kind === "page_count") {
        if (env.pageCount >= trigger.pages) fire();
      } else if (trigger.kind === "cart_value") {
        void env.fetchCart?.().then((total) => {
          if (total != null && cartMeets(total, trigger)) fire();
        });
      } else if (trigger.kind === "add_to_cart") {
        const onUpdated = () => fire();
        env.document.addEventListener("cart:updated", onUpdated);
        cleanups.push(() => env.document.removeEventListener("cart:updated", onUpdated));
      } else if (trigger.kind === "custom_event" && trigger.eventName) {
        const name = `ep:${trigger.eventName}`;
        const onCustom = () => fire();
        env.window.addEventListener(name, onCustom);
        cleanups.push(() => env.window.removeEventListener(name, onCustom));
      }
    } catch {
      /* never break the storefront */
    }
  }

  return () => {
    for (const stop of cleanups) {
      try {
        stop();
      } catch {
        /* ignore */
      }
    }
  };
}
