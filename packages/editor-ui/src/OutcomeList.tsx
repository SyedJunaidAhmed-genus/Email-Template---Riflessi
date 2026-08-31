import { Button } from "./Button";
import { Field, Select, TextInput } from "./Field";
import {
  addOutcome,
  moveOutcome,
  parseOutcomeRows,
  patchOutcome,
  removeOutcome,
  type OutcomeRow,
} from "@email-popup/games";

export type OutcomeListProps = {
  label: string;
  rows: unknown;
  minItems: number;
  maxItems: number;
  rewardOptions?: Array<{ value: string; label: string }>;
  onChange: (rows: OutcomeRow[]) => void;
};

export function OutcomeList({
  label,
  rows: raw,
  minItems,
  maxItems,
  rewardOptions = [],
  onChange,
}: OutcomeListProps) {
  const rows = parseOutcomeRows(raw);
  return (
    <div className="ep-ui-outcomes">
      <p className="ep-ui-outcomes__title">{label}</p>
      <ol className="ep-ui-outcomes__list">
        {rows.map((row, index) => (
          <li key={row.key} className="ep-ui-outcomes__row">
            <Field label="Label">
              <TextInput
                value={row.label}
                onChange={(event) => onChange(patchOutcome(rows, index, { label: event.target.value }))}
              />
            </Field>
            <Field label="Win probability" hint="%">
              <TextInput
                type="number"
                min={0}
                max={100}
                value={row.weight}
                onChange={(event) =>
                  onChange(patchOutcome(rows, index, { weight: Number(event.target.value) }))
                }
              />
            </Field>
            <Field label="Reward">
              {rewardOptions.length ? (
                <Select
                  value={row.rewardId || ""}
                  onChange={(event) =>
                    onChange(patchOutcome(rows, index, { rewardId: event.target.value }))
                  }
                >
                  <option value="">None</option>
                  {rewardOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <TextInput
                  value={row.rewardId || ""}
                  placeholder="Optional"
                  onChange={(event) =>
                    onChange(patchOutcome(rows, index, { rewardId: event.target.value }))
                  }
                />
              )}
            </Field>
            <div className="ep-ui-outcomes__tools">
              <Button
                variant="ghost"
                disabled={index === 0}
                onClick={() => onChange(moveOutcome(rows, index, -1))}
              >
                Up
              </Button>
              <Button
                variant="ghost"
                disabled={index === rows.length - 1}
                onClick={() => onChange(moveOutcome(rows, index, 1))}
              >
                Down
              </Button>
              <Button
                variant="ghost"
                disabled={rows.length <= minItems}
                disabledReason={`Keep at least ${minItems}`}
                onClick={() => onChange(removeOutcome(rows, index, minItems))}
              >
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        disabled={rows.length >= maxItems}
        disabledReason={`At most ${maxItems}`}
        onClick={() => onChange(addOutcome(rows, maxItems))}
      >
        Add
      </Button>
    </div>
  );
}
