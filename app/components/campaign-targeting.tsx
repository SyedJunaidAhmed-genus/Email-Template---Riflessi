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
import { polarisString } from "../lib/polaris-field";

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
        <s-select
          label="Match"
          value={mode}
          onChange={(event: Event) => setMode(polarisString(event) === "or" ? "or" : "and")}
        >
          <s-option value="and">all of</s-option>
          <s-option value="or">any of</s-option>
        </s-select>
        {rules.map((rule, index) => (
          <s-box key={`${rule.op}-${index}`} padding="base" border="base" borderRadius="base">
            <s-stack direction="block" gap="base">
              <s-text>{TARGETING_LABELS[rule.op]}</s-text>
              {rule.op === "path_matches" ? (
                <s-text-field
                  label="Pattern"
                  value={rule.pattern}
                  onInput={(event: Event) => patch(index, { ...rule, pattern: polarisString(event) })}
                />
              ) : null}
              {rule.op === "page_type" || rule.op === "referrer_domain" ? (
                <s-text-field
                  label={rule.op === "page_type" ? "Type" : "Domain"}
                  value={rule.is}
                  onInput={(event: Event) => patch(index, { ...rule, is: polarisString(event) })}
                />
              ) : null}
              {rule.op === "utm" ? (
                <s-stack direction="inline" gap="base">
                  <s-text-field
                    label="UTM key"
                    value={rule.key}
                    onInput={(event: Event) => patch(index, { ...rule, key: polarisString(event) })}
                  />
                  <s-text-field
                    label="UTM value"
                    value={rule.value}
                    onInput={(event: Event) => patch(index, { ...rule, value: polarisString(event) })}
                  />
                </s-stack>
              ) : null}
              {rule.op === "country" ? (
                <s-text-field
                  label="Countries"
                  value={rule.in.join(",")}
                  onInput={(event: Event) =>
                    patch(index, {
                      ...rule,
                      in: polarisString(event)
                        .split(",")
                        .map((item) => item.trim().toUpperCase())
                        .filter(Boolean),
                    })
                  }
                />
              ) : null}
              {rule.op === "cart_total" ? (
                <s-stack direction="inline" gap="base" alignItems="end">
                  <s-select
                    label="Cart"
                    value={rule.comparator}
                    onChange={(event: Event) =>
                      patch(index, { ...rule, comparator: polarisString(event) === "lte" ? "lte" : "gte" })
                    }
                  >
                    <s-option value="gte">at least</s-option>
                    <s-option value="lte">at most</s-option>
                  </s-select>
                  <s-text-field
                    label="Amount"
                    value={String(rule.amount)}
                    onInput={(event: Event) =>
                      patch(index, { ...rule, amount: Number(polarisString(event)) })
                    }
                  />
                </s-stack>
              ) : null}
              {rule.op === "time_window" ? (
                <s-stack direction="inline" gap="base">
                  <s-text-field
                    label="Start hour"
                    value={String(rule.startHour)}
                    onInput={(event: Event) =>
                      patch(index, { ...rule, startHour: Number(polarisString(event)) })
                    }
                  />
                  <s-text-field
                    label="End hour"
                    value={String(rule.endHour)}
                    onInput={(event: Event) =>
                      patch(index, { ...rule, endHour: Number(polarisString(event)) })
                    }
                  />
                </s-stack>
              ) : null}
              <s-button
                type="button"
                variant="secondary"
                tone="critical"
                onClick={() => setRules(rules.filter((_, i) => i !== index))}
              >
                Delete
              </s-button>
            </s-stack>
          </s-box>
        ))}
        <s-stack direction="inline" gap="base" alignItems="end">
          <s-select
            label="Add rule"
            value={addOp}
            onChange={(event: Event) => setAddOp(polarisString(event) as TargetingRule["op"])}
          >
            {TARGETING_OPS.map((op) => (
              <s-option key={op} value={op}>
                {TARGETING_LABELS[op]}
              </s-option>
            ))}
          </s-select>
          <s-button
            type="button"
            variant="primary"
            onClick={() => setRules([...rules, defaultTargetingRule(addOp)])}
          >
            Add rule
          </s-button>
        </s-stack>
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
