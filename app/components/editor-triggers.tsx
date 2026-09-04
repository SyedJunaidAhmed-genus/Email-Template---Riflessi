import { useState } from "react";
import { Button, Field, Select, TextInput } from "@email-popup/editor-ui";
import {
  defaultTrigger,
  TRIGGER_KINDS,
  TRIGGER_LABELS,
  type Trigger,
} from "../lib/triggers";

export function EditorTriggers({
  initial,
  onSave,
}: {
  initial: Trigger[];
  onSave: (triggers: Trigger[]) => void;
}) {
  const [items, setItems] = useState<Trigger[]>(initial);
  const [addKind, setAddKind] = useState<Trigger["kind"]>("time_delay");

  const patch = (index: number, next: Trigger) => {
    setItems(items.map((item, i) => (i === index ? next : item)));
  };

  return (
    <div className="ep-editor__props">
      <p className="ep-editor__muted">Any one of these can open the popup.</p>
      {items.map((trigger, index) => (
        <div key={`${trigger.kind}-${index}`} className="ep-editor__card">
          <strong>{TRIGGER_LABELS[trigger.kind]}</strong>
          {trigger.kind === "time_delay" || trigger.kind === "idle" ? (
            <Field label="Seconds">
              <TextInput
                type="number"
                value={trigger.seconds}
                onChange={(event) => patch(index, { ...trigger, seconds: Number(event.target.value) })}
              />
            </Field>
          ) : null}
          {trigger.kind === "scroll_depth" ? (
            <Field label="Percent">
              <TextInput
                type="number"
                value={trigger.percent}
                onChange={(event) => patch(index, { ...trigger, percent: Number(event.target.value) })}
              />
            </Field>
          ) : null}
          {trigger.kind === "fast_scroll_up" ? (
            <Field label="Min velocity (px/s)">
              <TextInput
                type="number"
                value={trigger.minVelocity}
                onChange={(event) =>
                  patch(index, { ...trigger, minVelocity: Number(event.target.value) })
                }
              />
            </Field>
          ) : null}
          {trigger.kind === "element_click" ? (
            <Field label="CSS selector">
              <TextInput
                value={trigger.selector}
                onChange={(event) => patch(index, { ...trigger, selector: event.target.value })}
              />
            </Field>
          ) : null}
          {trigger.kind === "page_count" ? (
            <Field label="Pages">
              <TextInput
                type="number"
                value={trigger.pages}
                onChange={(event) => patch(index, { ...trigger, pages: Number(event.target.value) })}
              />
            </Field>
          ) : null}
          {trigger.kind === "cart_value" ? (
            <>
              <Field label="Cart">
                <Select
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
                </Select>
              </Field>
              <Field label="Amount">
                <TextInput
                  type="number"
                  value={trigger.amount}
                  onChange={(event) => patch(index, { ...trigger, amount: Number(event.target.value) })}
                />
              </Field>
            </>
          ) : null}
          {trigger.kind === "custom_event" ? (
            <Field label="Event name">
              <TextInput
                value={trigger.eventName}
                onChange={(event) => patch(index, { ...trigger, eventName: event.target.value })}
              />
            </Field>
          ) : null}
          {trigger.kind !== "exit_intent" && trigger.kind !== "fast_scroll_up" ? (
            <Field label="Devices">
              <Select
                value={trigger.devices}
                onChange={(event) =>
                  patch(index, { ...trigger, devices: event.target.value as Trigger["devices"] } as Trigger)
                }
              >
                <option value="all">all</option>
                <option value="mobile">mobile</option>
                <option value="desktop">desktop</option>
              </Select>
            </Field>
          ) : null}
          <Button variant="secondary" onClick={() => setItems(items.filter((_, i) => i !== index))}>
            Delete
          </Button>
        </div>
      ))}
      <Field label="Add trigger">
        <Select value={addKind} onChange={(event) => setAddKind(event.target.value as Trigger["kind"])}>
          {TRIGGER_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {TRIGGER_LABELS[kind]}
            </option>
          ))}
        </Select>
      </Field>
      <Button variant="secondary" onClick={() => setItems([...items, defaultTrigger(addKind)])}>
        Add
      </Button>
      <Button variant="primary" onClick={() => onSave(items)}>
        Save triggers
      </Button>
    </div>
  );
}
