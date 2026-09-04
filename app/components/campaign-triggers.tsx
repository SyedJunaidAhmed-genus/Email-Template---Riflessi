import { useState } from "react";
import {
  defaultTrigger,
  parseTriggers,
  TRIGGER_KINDS,
  TRIGGER_LABELS,
  type Trigger,
} from "../lib/triggers";
import { polarisString } from "../lib/polaris-field";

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
          <s-box key={`${trigger.kind}-${index}`} padding="base" border="base" borderRadius="base">
            <s-stack direction="block" gap="base">
              <s-text>{TRIGGER_LABELS[trigger.kind]}</s-text>
              {trigger.kind === "time_delay" || trigger.kind === "idle" ? (
                <s-text-field
                  label="Seconds"
                  value={String(trigger.seconds)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, seconds: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "scroll_depth" ? (
                <s-text-field
                  label="Percent"
                  value={String(trigger.percent)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, percent: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "fast_scroll_up" ? (
                <s-text-field
                  label="Min velocity (px/s)"
                  value={String(trigger.minVelocity)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, minVelocity: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "element_click" ? (
                <s-text-field
                  label="CSS selector"
                  value={trigger.selector}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, selector: polarisString(event) })
                  }
                />
              ) : null}
              {trigger.kind === "page_count" ? (
                <s-text-field
                  label="Pages"
                  value={String(trigger.pages)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, pages: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "cart_value" ? (
                <s-stack direction="inline" gap="base" alignItems="end">
                  <s-select
                    label="Cart"
                    value={trigger.comparator}
                    onChange={(event: Event) =>
                      patch(index, {
                        ...trigger,
                        comparator: polarisString(event) === "lte" ? "lte" : "gte",
                      })
                    }
                  >
                    <s-option value="gte">at least</s-option>
                    <s-option value="lte">at most</s-option>
                  </s-select>
                  <s-text-field
                    label="Amount"
                    value={String(trigger.amount)}
                    onInput={(event: Event) =>
                      patch(index, { ...trigger, amount: Number(polarisString(event)) })
                    }
                  />
                </s-stack>
              ) : null}
              {trigger.kind === "custom_event" ? (
                <s-text-field
                  label="Event name"
                  value={trigger.eventName}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, eventName: polarisString(event) })
                  }
                />
              ) : null}
              {trigger.kind !== "exit_intent" && trigger.kind !== "fast_scroll_up" ? (
                <s-select
                  label="Devices"
                  value={trigger.devices}
                  onChange={(event: Event) =>
                    patch(index, {
                      ...trigger,
                      devices: polarisString(event) as Trigger["devices"],
                    } as Trigger)
                  }
                >
                  <s-option value="all">all</s-option>
                  <s-option value="mobile">mobile</s-option>
                  <s-option value="desktop">desktop</s-option>
                </s-select>
              ) : null}
              <s-button
                type="button"
                variant="secondary"
                tone="critical"
                onClick={() => setItems(items.filter((_, i) => i !== index))}
              >
                Delete
              </s-button>
            </s-stack>
          </s-box>
        ))}
        <s-stack direction="inline" gap="base" alignItems="end">
          <s-select
            label="Add trigger"
            value={addKind}
            onChange={(event: Event) => setAddKind(polarisString(event) as Trigger["kind"])}
          >
            {TRIGGER_KINDS.map((kind) => (
              <s-option key={kind} value={kind}>
                {TRIGGER_LABELS[kind]}
              </s-option>
            ))}
          </s-select>
          <s-button type="button" variant="primary" onClick={() => setItems([...items, defaultTrigger(addKind)])}>
            Add
          </s-button>
        </s-stack>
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
