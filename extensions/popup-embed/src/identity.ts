/** Visitor identity and __ep_state (SPEC 6.3). */

export const VID_KEY = "__ep_vid";
export const STATE_KEY = "__ep_state";
export const VID_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

export type EpCampaignState = {
  lastSeenAt?: number;
  lastClosedAt?: number;
  converted?: boolean;
  variantId?: string;
  holdout?: boolean;
  lastHoldoutSessionAt?: string;
  lastExposedSessionAt?: string;
};

export type EpState = {
  vid: string;
  firstSeen: number;
  sessionStart: number;
  lastPopupAt: number | null;
  lastClosedAt: number | null;
  campaigns: Record<string, EpCampaignState>;
  subscribed: boolean;
};

export type IdentityHost = {
  now: () => number;
  getLocal: (key: string) => string | null;
  setLocal: (key: string, value: string) => void;
  getCookie: (name: string) => string | undefined;
  setCookie: (name: string, value: string, maxAgeSec: number) => void;
};

let memoryVid: string | undefined;
let memoryState: EpState | undefined;
let sessionStart = 0;

export function resetIdentityMemory(): void {
  memoryVid = undefined;
  memoryState = undefined;
  sessionStart = 0;
}

export function newVisitorId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const n = (Math.random() * 16) | 0;
    const v = ch === "x" ? n : (n & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function browserIdentityHost(): IdentityHost {
  return {
    now: () => Date.now(),
    getLocal(key) {
      try {
        return globalThis.localStorage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setLocal(key, value) {
      try {
        globalThis.localStorage?.setItem(key, value);
      } catch {
        /* private browsing */
      }
    },
    getCookie(name) {
      try {
        const raw = globalThis.document?.cookie || "";
        const parts = raw.split(";");
        for (const part of parts) {
          const [k, ...rest] = part.trim().split("=");
          if (k === name) return decodeURIComponent(rest.join("="));
        }
      } catch {
        /* ignore */
      }
      return undefined;
    },
    setCookie(name, value, maxAgeSec) {
      try {
        if (!globalThis.document) return;
        globalThis.document.cookie =
          `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSec}; SameSite=Lax`;
      } catch {
        /* ignore */
      }
    },
  };
}

function parseState(raw: string | null, vid: string, now: number): EpState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<EpState>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      vid: typeof parsed.vid === "string" && parsed.vid ? parsed.vid : vid,
      firstSeen: typeof parsed.firstSeen === "number" ? parsed.firstSeen : now,
      sessionStart: now,
      lastPopupAt: typeof parsed.lastPopupAt === "number" ? parsed.lastPopupAt : null,
      lastClosedAt: typeof parsed.lastClosedAt === "number" ? parsed.lastClosedAt : null,
      campaigns:
        parsed.campaigns && typeof parsed.campaigns === "object" ? parsed.campaigns : {},
      subscribed: Boolean(parsed.subscribed),
    };
  } catch {
    return null;
  }
}

export function visitorTypeFromState(state: Pick<EpState, "firstSeen" | "sessionStart">): "new" | "returning" {
  return state.firstSeen < state.sessionStart ? "returning" : "new";
}

export function loadVisitor(host: IdentityHost = browserIdentityHost()): EpState {
  const now = host.now();
  if (!sessionStart) sessionStart = now;

  let vid: string | undefined;
  try {
    vid = host.getLocal(VID_KEY) || undefined;
  } catch {
    vid = undefined;
  }
  if (!vid) {
    try {
      vid = host.getCookie(VID_KEY);
    } catch {
      vid = undefined;
    }
  }
  if (!vid) vid = memoryVid;
  if (!vid) vid = newVisitorId();
  memoryVid = vid;
  try {
    host.setLocal(VID_KEY, vid);
  } catch {
    /* memory only */
  }
  try {
    host.setCookie(VID_KEY, vid, VID_COOKIE_MAX_AGE);
  } catch {
    /* memory only */
  }

  let stored: EpState | null = null;
  try {
    stored = parseState(host.getLocal(STATE_KEY), vid, now);
  } catch {
    stored = null;
  }
  const state: EpState = stored
    ? { ...stored, vid, sessionStart }
    : memoryState
      ? { ...memoryState, vid, sessionStart }
      : {
          vid,
          firstSeen: now,
          sessionStart,
          lastPopupAt: null,
          lastClosedAt: null,
          campaigns: {},
          subscribed: false,
        };
  memoryState = state;
  persistState(state, host);
  return state;
}

export function persistState(state: EpState, host: IdentityHost = browserIdentityHost()): void {
  memoryState = state;
  try {
    host.setLocal(STATE_KEY, JSON.stringify(state));
  } catch {
    /* memory only */
  }
}

export function patchCampaign(
  campaignId: string,
  patch: Partial<EpCampaignState>,
  extras: Partial<Pick<EpState, "lastPopupAt" | "lastClosedAt" | "subscribed">> = {},
  host: IdentityHost = browserIdentityHost(),
): EpState {
  const state = loadVisitor(host);
  const prev = state.campaigns[campaignId] || {};
  state.campaigns[campaignId] = { ...prev, ...patch };
  if (extras.lastPopupAt !== undefined) state.lastPopupAt = extras.lastPopupAt;
  if (extras.lastClosedAt !== undefined) state.lastClosedAt = extras.lastClosedAt;
  if (extras.subscribed !== undefined) state.subscribed = extras.subscribed;
  persistState(state, host);
  return state;
}

export function campaignWasSeen(state: EpState, campaignId: string, days: number, now: number): boolean {
  const row = state.campaigns[campaignId];
  const ts = row?.lastClosedAt ?? row?.lastSeenAt;
  if (!ts) return false;
  return now - ts < days * 86400000;
}

/** Shop-local calendar day YYYY-MM-DD (SPEC 15.2 unique counting). */
export function shopCalendarDay(ms: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

/** Unique fires once per campaign per shop-local day, only after an impression. */
export function shouldCountUnique(
  lastSeenAt: number | undefined,
  now: number,
  timeZone: string,
): boolean {
  if (!lastSeenAt) return true;
  return shopCalendarDay(lastSeenAt, timeZone) < shopCalendarDay(now, timeZone);
}
