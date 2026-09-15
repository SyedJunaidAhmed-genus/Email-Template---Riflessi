import { useEffect, useId, useRef, useState } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { TextInput } from "./Field";
import { filterFonts, isSystemFont } from "./fonts";

type FontRef = {
  family: string;
  source: "google" | "system" | "custom";
  url?: string;
  weights: number[];
};

export function FontFamilySelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: FontRef;
  onChange: (font: FontRef) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState(false);
  const [customFamily, setCustomFamily] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const matches = filterFonts(query);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setCustom(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (family: string) => {
    onChange({
      ...value,
      family,
      source: isSystemFont(family) ? "system" : "google",
      url: undefined,
    });
    setOpen(false);
    setCustom(false);
    setQuery("");
  };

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
          <span className="ep-ui-font-mark" aria-hidden>
            A
          </span>
          <span className="ep-ui-token-select__label">{value.family}</span>
          <CaretDown size={16} weight="regular" aria-hidden />
        </button>
        {open ? (
          <div className="ep-ui-token-select__menu" id={listId} role="listbox">
            <TextInput
              className="ep-ui-font-search"
              value={query}
              placeholder="Search fonts"
              aria-label={`Search ${label}`}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
            {custom ? (
              <div className="ep-ui-font-custom">
                <TextInput
                  value={customFamily}
                  placeholder="Font family"
                  aria-label="Custom font family"
                  onChange={(event) => setCustomFamily(event.currentTarget.value)}
                />
                <TextInput
                  value={customUrl}
                  placeholder="Stylesheet URL (optional)"
                  aria-label="Custom font URL"
                  onChange={(event) => setCustomUrl(event.currentTarget.value)}
                />
                <button
                  type="button"
                  className="ep-ui-add-color"
                  disabled={!customFamily.trim()}
                  onClick={() => {
                    const family = customFamily.trim();
                    if (!family) return;
                    onChange({
                      ...value,
                      family,
                      source: customUrl.trim() ? "custom" : "google",
                      url: customUrl.trim() || undefined,
                    });
                    setOpen(false);
                    setCustom(false);
                    setCustomFamily("");
                    setCustomUrl("");
                    setQuery("");
                  }}
                >
                  Add custom font
                </button>
              </div>
            ) : (
              <>
                {matches.map((family) => (
                  <button
                    key={family}
                    type="button"
                    role="option"
                    aria-selected={family === value.family}
                    className={["ep-ui-token-select__option", family === value.family ? "is-on" : ""]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => pick(family)}
                  >
                    <span className="ep-ui-font-mark" aria-hidden>
                      A
                    </span>
                    <span>{family}</span>
                  </button>
                ))}
                <button type="button" className="ep-ui-add-color" onClick={() => setCustom(true)}>
                  Add custom font…
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
