import { useState } from "react";
import {
  defaultTargeting,
  defaultTargetingRule,
  parseTargeting,
  TARGETING_LABELS,
  TARGETING_OPS,
  type Targeting,
  type TargetingRule,
} from "../lib/targeting";

export function CampaignTargeting({ initial }: { initial: Targeting }) {
  const [mode, setMode] = useState<"and" | "or">(initial.op);
  const [rules, setRules] = useState<TargetingRule[]>(initial.op === "or" ? initial.any : initial.all);
  const [addOp, setAddOp] = useState<TargetingRule["op"]>("path_matches");
  const value: Targeting = mode === "or" ? { op: "or", any: rules } : { op: "and", all: rules };

  const patch = (index: number, next: TargetingRule) => {
    setRules(rules.map((item, i) => (i === index ? next : item)));
  };

  return (
    <s-section heading="Targeting">
      <input type="hidden" name="targetingJson" value={JSON.stringify(value)} />
      <s-stack direction="block" gap="base">
        <s-text>Show this popup when</s-text>
        <label>
          <select value={mode} onChange={(event) => setMode(event.target.value === "or" ? "or" : "and")}>
            <option value="and">all of</option>
            <option value="or">any of</option>
          </select>
        </label>
        {rules.map((rule, index) => (
          <div key={`${rule.op}-${index}`}>
            <p>{TARGETING_LABELS[rule.op]}</p>
            {rule.op === "path_matches" ? (
              <label>
                Pattern
                <input value={rule.pattern} onChange={(event) => patch(index, { ...rule, pattern: event.target.value })} />
              </label>
            ) : null}
            {rule.op === "page_type" || rule.op === "referrer_domain" ? (
              <label>
                {rule.op === "page_type" ? "Type" : "Domain"}
                <input value={rule.is} onChange={(event) => patch(index, { ...rule, is: event.target.value })} />
              </label>
            ) : null}
            {rule.op === "utm" ? (
              <label>
                UTM
                <input value={rule.key} onChange={(event) => patch(index, { ...rule, key: event.target.value })} />
                <input value={rule.value} onChange={(event) => patch(index, { ...rule, value: event.target.value })} />
              </label>
            ) : null}
            {rule.op === "country" ? (
              <label>
                Countries
                <input
                  value={rule.in.join(",")}
                  onChange={(event) =>
                    patch(index, {
                      ...rule,
                      in: event.target.value
                        .split(",")
                        .map((item) => item.trim().toUpperCase())
                        .filter(Boolean),
                    })
                  }
                />
              </label>
            ) : null}
            {rule.op === "cart_total" ? (
              <label>
                Cart
                <select
                  value={rule.comparator}
                  onChange={(event) =>
                    patch(index, { ...rule, comparator: event.target.value === "lte" ? "lte" : "gte" })
                  }
                >
                  <option value="gte">at least</option>
                  <option value="lte">at most</option>
                </select>
                <input
                  type="number"
                  value={rule.amount}
                  onChange={(event) => patch(index, { ...rule, amount: Number(event.target.value) })}
                />
              </label>
            ) : null}
            {rule.op === "time_window" ? (
              <label>
                Hours
                <input
                  type="number"
                  value={rule.startHour}
                  onChange={(event) => patch(index, { ...rule, startHour: Number(event.target.value) })}
                />
                <input
                  type="number"
                  value={rule.endHour}
                  onChange={(event) => patch(index, { ...rule, endHour: Number(event.target.value) })}
                />
              </label>
            ) : null}
            <button type="button" onClick={() => setRules(rules.filter((_, i) => i !== index))}>
              Remove
            </button>
          </div>
        ))}
        <label>
          Add rule
          <select value={addOp} onChange={(event) => setAddOp(event.target.value as TargetingRule["op"])}>
            {TARGETING_OPS.map((op) => (
              <option key={op} value={op}>
                {TARGETING_LABELS[op]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setRules([...rules, defaultTargetingRule(addOp)])}>
          Add rule
        </button>
      </s-stack>
    </s-section>
  );
}

export function targetingFromForm(form: FormData): Targeting {
  const raw = String(form.get("targetingJson") || "");
  try {
    return parseTargeting(JSON.parse(raw || "{}"));
  } catch {
    return defaultTargeting();
  }
}
