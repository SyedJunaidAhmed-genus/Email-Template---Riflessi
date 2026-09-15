import { useEffect, useId, useRef, useState } from "react";
import { CaretDown, Plus, X } from "@phosphor-icons/react";
import { TextInput } from "./Field";
import { colorTokenLabel, hexForColorInput, normalizeThemeHex } from "./color";

export function ColorSwatchRow({
  token,
  value,
  required,
  onChange,
  onRemove,
}: {
  token: string;
  value: string;
  required?: boolean;
  onChange: (hex: string) => void;
  onRemove?: () => void;
}) {
  const hex = hexForColorInput(value);
  return (
    <div className={["ep-ui-swatch-row", onRemove ? "" : "ep-ui-swatch-row--plain"].filter(Boolean).join(" ")}>
      <label className="ep-ui-swatch" title={`Pick ${colorTokenLabel(token)}`}>
        <span className="ep-ui-swatch__chip" style={{ background: hex }} />
        <input
          type="color"
          value={hex}
          aria-label={`${colorTokenLabel(token)} colour`}
          onChange={(event) => onChange(normalizeThemeHex(event.currentTarget.value))}
        />
      </label>
      <div className="ep-ui-swatch-row__copy">
        <span className="ep-ui-swatch-row__name">{colorTokenLabel(token)}</span>
        <TextInput
          className="ep-ui-swatch-row__hex"
          value={value}
          aria-label={`${colorTokenLabel(token)} hex`}
          onChange={(event) => onChange(event.currentTarget.value)}
          onBlur={(event) => onChange(normalizeThemeHex(event.currentTarget.value))}
        />
      </div>
      {onRemove ? (
        <button
          type="button"
          className="ep-ui-iconbtn"
          disabled={required}
          title={required ? "Brand colours cannot be removed" : `Remove ${colorTokenLabel(token)}`}
          onClick={onRemove}
        >
          <X size={16} weight="regular" aria-hidden />
          <span className="ep-ui-sr">Remove {colorTokenLabel(token)}</span>
        </button>
      ) : null}
    </div>
  );
}

export function ColorTokenSelect({
  label,
  value,
  colors,
  onChange,
}: {
  label: string;
  value: string;
  colors: Record<string, string>;
  onChange: (token: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = colors[value] || "#000000";

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="ep-ui-field">
      <span className="ep-ui-field__label">{label}</span>
      <div className="ep-ui-token-select" ref={rootRef}>
        <button
          type="button"
          className="ep-ui-token-select__btn"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="ep-ui-swatch__chip" style={{ background: hexForColorInput(selected) }} />
          <span className="ep-ui-token-select__label">{colorTokenLabel(value)}</span>
          <CaretDown size={16} weight="regular" aria-hidden />
        </button>
        {open ? (
          <div className="ep-ui-token-select__menu" id={listId} role="listbox">
            {Object.entries(colors).map(([token, hex]) => (
              <button
                key={token}
                type="button"
                role="option"
                aria-selected={token === value}
                className={["ep-ui-token-select__option", token === value ? "is-on" : ""]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => {
                  onChange(token);
                  setOpen(false);
                }}
              >
                <span className="ep-ui-swatch__chip" style={{ background: hexForColorInput(hex) }} />
                <span>{colorTokenLabel(token)}</span>
                <span className="ep-ui-token-select__hex">{normalizeThemeHex(hex)}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function AddColorButton({
  onClick,
  children = "Add a color",
}: {
  onClick: () => void;
  children?: string;
}) {
  return (
    <button type="button" className="ep-ui-add-color" onClick={onClick}>
      <Plus size={16} weight="regular" aria-hidden />
      {children}
    </button>
  );
}
