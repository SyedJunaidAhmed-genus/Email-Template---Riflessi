import { useState } from "react";
import {
  defaultTrigger,
  parseTriggers,
  TRIGGER_KINDS,
  TRIGGER_LABELS,
  type Trigger,
} from "../lib/triggers";

export function CampaignTriggers({ initial }: { initial: Trigger[] }) {
  const [items, setItems] = useState<Trigger[]>(initial);
  const [addKind, setAddKind] = useState<Trigger["kind"]>("time_delay");

  const patch = (index: number, next: Trigger) => {
    setItems(items.map((item, i) => (i === index ? next : item)));
  };

  return (
    <s-section heading="Triggers">
      <input type="hidden" name="triggersJson" value={JSON.stringify(items)} />
      <s-stack direction="block" gap="base">
        <s-text>Any one of these can open the popup.</s-text>
        {items.map((trigger, index) => (
          <div key={`${trigger.kind}-${index}`}>
            <p>{TRIGGER_LABELS[trigger.kind]}</p>
            {trigger.kind === "time_delay" || trigger.kind === "idle" ? (
              <label>
                Seconds
                <input
                  type="number"
                  value={trigger.seconds}
                  onChange={(event) => patch(index, { ...trigger, seconds: Number(event.target.value) })}
                />
              </label>
            ) : null}
            {trigger.kind === "scroll_depth" ? (
              <label>
                Percent
                <input
                  type="number"
                  value={trigger.percent}
                  onChange={(event) => patch(index, { ...trigger, percent: Number(event.target.value) })}
                />
              </label>
            ) : null}
            {trigger.kind === "fast_scroll_up" ? (
              <label>
                Min velocity (px/s)
                <input
                  type="number"
                  value={trigger.minVelocity}
                  onChange={(event) =>
                    patch(index, { ...trigger, minVelocity: Number(event.target.value) })
                  }
                />
              </label>
            ) : null}
            {trigger.kind === "element_click" ? (
              <label>
                CSS selector
                <input
                  type="text"
                  value={trigger.selector}
                  onChange={(event) => patch(index, { ...trigger, selector: event.target.value })}
                />
              </label>
            ) : null}
            {trigger.kind === "page_count" ? (
              <label>
                Pages
                <input
                  type="number"
                  value={trigger.pages}
                  onChange={(event) => patch(index, { ...trigger, pages: Number(event.target.value) })}
                />
              </label>
            ) : null}
            {trigger.kind === "cart_value" ? (
              <label>
                Cart
                <select
                  value={trigger.comparator}
                  onChange={(event) =>
                    patch(index, {
                      ...trigger,
                      comparator: event.target.value === "lte" ? "lte" : "gte",
                    })
                  }
                >
                  <option value="gte">at least</option>
                  <option value="lte">at most</option>
                </select>
                <input
                  type="number"
                  value={trigger.amount}
                  onChange={(event) => patch(index, { ...trigger, amount: Number(event.target.value) })}
                />
              </label>
            ) : null}
            {trigger.kind === "custom_event" ? (
              <label>
                Event name
                <input
                  type="text"
                  value={trigger.eventName}
                  onChange={(event) => patch(index, { ...trigger, eventName: event.target.value })}
                />
              </label>
            ) : null}
            {trigger.kind !== "exit_intent" && trigger.kind !== "fast_scroll_up" ? (
              <label>
                Devices
                <select
                  value={trigger.devices}
                  onChange={(event) =>
                    patch(index, { ...trigger, devices: event.target.value as Trigger["devices"] } as Trigger)
                  }
                >
                  <option value="all">all</option>
                  <option value="mobile">mobile</option>
                  <option value="desktop">desktop</option>
                </select>
              </label>
            ) : null}
            <button type="button" onClick={() => setItems(items.filter((_, i) => i !== index))}>
              Remove
            </button>
          </div>
        ))}
        <label>
          Add trigger
          <select
            value={addKind}
            onChange={(event) => setAddKind(event.target.value as Trigger["kind"])}
          >
            {TRIGGER_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {TRIGGER_LABELS[kind]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setItems([...items, defaultTrigger(addKind)])}>
          Add
        </button>
      </s-stack>
    </s-section>
  );
}

export function triggersFromForm(form: FormData): Trigger[] {
  const raw = String(form.get("triggersJson") || "[]");
  try {
    return parseTriggers(JSON.parse(raw));
  } catch {
    return [];
  }
}
