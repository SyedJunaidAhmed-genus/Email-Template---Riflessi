import type { ConfigField } from "@email-popup/games";
import { OutcomeList } from "./OutcomeList";
import { ColorTokenSelect } from "./ColorSwatch";
import { Field, Select, TextInput } from "./Field";

export type GameConfigFormProps = {
  schema: ConfigField[];
  value: Record<string, unknown>;
  colors?: Record<string, string>;
  colorTokens?: string[];
  rewardOptions?: Array<{ value: string; label: string }>;
  onChange: (next: Record<string, unknown>) => void;
};

function colorMapFrom(props: { colors?: Record<string, string>; colorTokens?: string[] }): Record<string, string> {
  if (props.colors && Object.keys(props.colors).length) return props.colors;
  return Object.fromEntries((props.colorTokens || []).map((token) => [token, "#000000"]));
}

export function GameConfigForm({
  schema,
  value,
  colors,
  colorTokens = [],
  rewardOptions = [],
  onChange,
}: GameConfigFormProps) {
  const colorMap = colorMapFrom({ colors, colorTokens });
  return (
    <div className="ep-ui-game-config">
      {schema.map((field) => (
        <GameConfigField
          key={field.key}
          field={field}
          value={value}
          colors={colorMap}
          rewardOptions={rewardOptions}
          onChange={onChange}
        />
      ))}
    </div>
  );
}

function GameConfigField({
  field,
  value,
  colors,
  rewardOptions,
  onChange,
}: {
  field: ConfigField;
  value: Record<string, unknown>;
  colors: Record<string, string>;
  rewardOptions: Array<{ value: string; label: string }>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const current = value[field.key];
  const set = (next: unknown) => onChange({ ...value, [field.key]: next });

  if (field.type === "group") {
    const nested =
      current && typeof current === "object" ? (current as Record<string, unknown>) : {};
    return (
      <fieldset className="ep-ui-game-config__group">
        <legend>{field.label}</legend>
        <GameConfigForm
          schema={field.fields}
          value={nested}
          colors={colors}
          rewardOptions={rewardOptions}
          onChange={set}
        />
      </fieldset>
    );
  }

  if (field.type === "outcome_list") {
    return (
      <OutcomeList
        label={field.label}
        rows={current}
        minItems={field.minItems}
        maxItems={field.maxItems}
        valueMode={field.valueMode}
        rewardOptions={rewardOptions}
        onChange={set}
      />
    );
  }

  if (field.type === "toggle") {
    return (
      <label className="ep-ui-field">
        <span className="ep-ui-field__label">
          <input
            type="checkbox"
            checked={field.locked ? true : Boolean(current)}
            disabled={Boolean(field.locked)}
            onChange={(event) => {
              if (field.locked) return;
              set(event.target.checked);
            }}
          />
          {field.label}
        </span>
        {field.help ? <span className="ep-ui-field__hint">{field.help}</span> : null}
      </label>
    );
  }

  if (field.type === "select") {
    return (
      <Field label={field.label}>
        <Select value={String(current ?? "")} onChange={(event) => set(event.target.value)}>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
    );
  }

  if (field.type === "color_token") {
    return (
      <ColorTokenSelect
        label={field.label}
        value={String(current ?? "")}
        colors={colors}
        onChange={(token) => set(token)}
      />
    );
  }

  if (field.type === "reward") {
    return (
      <Field label={field.label}>
        {rewardOptions.length ? (
          <Select value={String(current ?? "")} onChange={(event) => set(event.target.value)}>
            <option value="">None</option>
            {rewardOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        ) : (
          <TextInput
            value={String(current ?? "")}
            placeholder="Optional"
            onChange={(event) => set(event.target.value)}
          />
        )}
      </Field>
    );
  }

  if (field.type === "number") {
    return (
      <Field label={field.label} hint={field.suffix}>
        <TextInput
          type="number"
          min={field.min}
          max={field.max}
          step={field.step}
          value={current == null ? "" : Number(current)}
          onChange={(event) => set(Number(event.target.value))}
        />
      </Field>
    );
  }

  return (
    <Field label={field.label} hint={field.type === "text" ? field.help : undefined}>
      <TextInput
        value={String(current ?? "")}
        maxLength={field.type === "text" ? field.maxLength : undefined}
        onChange={(event) => set(event.target.value)}
      />
    </Field>
  );
}
