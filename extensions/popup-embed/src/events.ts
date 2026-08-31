/** Batched storefront events (SPEC 6.11). */

export type TrackEvent = {
  t: number;
  campaignId: string;
  variantId?: string | null;
  event: string;
  stepId?: string | null;
  payload?: Record<string, unknown>;
};

export type BatcherTimers = {
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
};

export const EVENT_FLUSH_MS = 1000;
export const EVENT_BATCH_SIZE = 8;

export function createEventBatcher(input: {
  flush: (events: TrackEvent[]) => void;
  now?: () => number;
  timers?: BatcherTimers;
}): { enqueue: (event: Omit<TrackEvent, "t"> & { t?: number }) => void; drain: () => void } {
  const now = input.now ?? (() => Date.now());
  const timers = input.timers ?? {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id) => globalThis.clearTimeout(id),
  };
  let buffer: TrackEvent[] = [];
  let timer: number | undefined;

  const drain = () => {
    if (timer != null) {
      timers.clearTimeout(timer);
      timer = undefined;
    }
    if (buffer.length === 0) return;
    const events = buffer;
    buffer = [];
    try {
      input.flush(events);
    } catch {
      /* never block the storefront */
    }
  };

  const enqueue = (event: Omit<TrackEvent, "t"> & { t?: number }) => {
    buffer.push({
      t: event.t ?? now(),
      campaignId: event.campaignId,
      variantId: event.variantId ?? null,
      event: event.event,
      stepId: event.stepId ?? null,
      payload: event.payload ?? {},
    });
    if (buffer.length >= EVENT_BATCH_SIZE) {
      drain();
      return;
    }
    if (timer == null) {
      timer = timers.setTimeout(drain, EVENT_FLUSH_MS);
    }
  };

  return { enqueue, drain };
}

export function sendTrackPayload(input: {
  proxy: string;
  shop: string;
  vid: string;
  events: TrackEvent[];
}): void {
  if (!input.events.length) return;
  const body = JSON.stringify({ vid: input.vid, events: input.events });
  const url = input.proxy + "/track?shop=" + encodeURIComponent(input.shop);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(url, blob)) return;
    }
  } catch {
    /* fall through */
  }
  try {
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never break the storefront */
  }
}
