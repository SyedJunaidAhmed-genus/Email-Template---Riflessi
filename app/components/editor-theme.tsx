import { useState } from "react";
import {
  DEFAULT_THEME_TOKENS,
  REQUIRED_COLOR_TOKENS,
  type PopupDocument,
  type ThemeTokens,
} from "@email-popup/schema";
import {
  AddColorButton,
  Button,
  ColorSwatchRow,
  ErrorText,
  Field,
  FontFamilySelect,
  NumberInput,
  PanelSection,
  colorTokenLabel,
  nextColorTokenKey,
  nextStyleKey,
  sortThemeColorEntries,
  textStyleSummary,
  themeTextContrastWarnings,
} from "@email-popup/editor-ui";
import type { BrandColorSet } from "../lib/brand-import";
import { SharedStyleEditor } from "./editor-properties";
import { type StyleFamily } from "../lib/editor-properties";

type Props = {
  doc: PopupDocument;
  onChange: (doc: PopupDocument) => void;
  onImportColors: () => void;
  onImportFonts: () => void;
  onPickScheme: (schemeId: string) => void;
  brandSchemes: BrandColorSet[];
};

function patchTheme(doc: PopupDocument, theme: Partial<ThemeTokens>): PopupDocument {
  return { ...doc, theme: { ...doc.theme, ...theme } };
}

function ResetBrandButton({ what, onClick }: { what: string; onClick: () => void }) {
  const label = `Reset to brand ${what}`;
  return (
    <Button variant="ghost" aria-label={label} title={label} onClick={onClick}>
      Reset
    </Button>
  );
}

export function EditorThemeRail({
  doc,
  onChange,
  onImportColors,
  onImportFonts,
  onPickScheme,
  brandSchemes,
}: Props) {
  const [openStyle, setOpenStyle] = useState<{ family: StyleFamily; name: string } | null>(null);

  return (
    <>
      <PanelSection
        title="Colors"
        defaultOpen
        action={
          <ResetBrandButton
            what="colors"
            onClick={() =>
              onChange(patchTheme(doc, { colors: { ...doc.theme.colors, ...DEFAULT_THEME_TOKENS.colors } }))
            }
          />
        }
      >
        {sortThemeColorEntries(doc.theme.colors, REQUIRED_COLOR_TOKENS).map(([key, value]) => (
          <ColorSwatchRow
            key={key}
            token={key}
            value={value}
            onChange={(hex) =>
              onChange(patchTheme(doc, { colors: { ...doc.theme.colors, [key]: hex } }))
            }
            onRemove={
              REQUIRED_COLOR_TOKENS.includes(key as (typeof REQUIRED_COLOR_TOKENS)[number])
                ? undefined
                : () => {
                    const colors = { ...doc.theme.colors };
                    delete colors[key];
                    onChange(patchTheme(doc, { colors }));
                  }
            }
          />
        ))}
        <AddColorButton
          onClick={() => {
            const key = nextColorTokenKey(doc.theme.colors);
            onChange(patchTheme(doc, { colors: { ...doc.theme.colors, [key]: "#FFFFFF" } }));
          }}
        />
        <Button variant="ghost" onClick={onImportColors}>
          Import colors from your storefront
        </Button>
        {brandSchemes.length > 1 ? (
          <div className="ep-ui-scheme-list">
            <p className="ep-ui-field__hint">Pick the storefront scheme to use.</p>
            {brandSchemes.map((scheme) => (
              <button
                key={scheme.id}
                type="button"
                className="ep-ui-scheme"
                onClick={() => onPickScheme(scheme.id)}
              >
                <span className="ep-ui-scheme__chips" aria-hidden>
                  {(["text", "background", "accent", "accentForeground"] as const).map((token) => (
                    <span
                      key={token}
                      className="ep-ui-swatch__chip"
                      style={{ background: scheme.colors[token] }}
                    />
                  ))}
                </span>
                <span>{scheme.label}</span>
              </button>
            ))}
          </div>
        ) : null}
        {themeTextContrastWarnings(doc.theme.colors).map((warning) => (
          <ErrorText key={warning.pair}>{warning.message}</ErrorText>
        ))}
      </PanelSection>

      <PanelSection
        title="Fonts"
        defaultOpen
        action={
          <ResetBrandButton
            what="fonts"
            onClick={() => onChange(patchTheme(doc, { fonts: DEFAULT_THEME_TOKENS.fonts }))}
          />
        }
      >
        <FontFamilySelect
          label="Display font"
          value={doc.theme.fonts.display}
          onChange={(display) => onChange(patchTheme(doc, { fonts: { ...doc.theme.fonts, display } }))}
        />
        <FontFamilySelect
          label="Body font"
          value={doc.theme.fonts.body}
          onChange={(body) => onChange(patchTheme(doc, { fonts: { ...doc.theme.fonts, body } }))}
        />
        <Button variant="ghost" onClick={onImportFonts}>
          Import fonts from your storefront
        </Button>
      </PanelSection>

      <PanelSection
        title="Border radius"
        action={
          <ResetBrandButton
            what="border radius"
            onClick={() => onChange(patchTheme(doc, { radius: DEFAULT_THEME_TOKENS.radius }))}
          />
        }
      >
        <Field label="Corner rounding">
          <NumberInput
            type="number"
            min={0}
            unit="px"
            value={doc.theme.radius.base}
            onChange={(event) =>
              onChange(patchTheme(doc, { radius: { base: Number(event.currentTarget.value) } }))
            }
          />
        </Field>
      </PanelSection>

      <StyleFamilySection
        title="Text styles"
        family="textStyles"
        addLabel="Add text style"
        doc={doc}
        openStyle={openStyle}
        onOpen={setOpenStyle}
        onChange={onChange}
        summary={(name) => {
          const spec = doc.theme.textStyles[name];
          return spec ? textStyleSummary(spec, doc.theme.fonts) : "";
        }}
        onAdd={() => {
          const key = nextStyleKey(doc.theme.textStyles, "style");
          onChange(
            patchTheme(doc, {
              textStyles: { ...doc.theme.textStyles, [key]: { ...DEFAULT_THEME_TOKENS.textStyles.body } },
            }),
          );
        }}
        onReset={() => onChange(patchTheme(doc, { textStyles: DEFAULT_THEME_TOKENS.textStyles }))}
      />

      <StyleFamilySection
        title="Button styles"
        family="buttonStyles"
        addLabel="Add button style"
        doc={doc}
        openStyle={openStyle}
        onOpen={setOpenStyle}
        onChange={onChange}
        summary={(name) => {
          const spec = doc.theme.buttonStyles[name];
          return spec ? `${spec.textStyle} · ${colorTokenLabel(spec.backgroundToken)}` : "";
        }}
        onAdd={() => {
          const key = nextStyleKey(doc.theme.buttonStyles, "style");
          onChange(
            patchTheme(doc, {
              buttonStyles: { ...doc.theme.buttonStyles, [key]: { ...DEFAULT_THEME_TOKENS.buttonStyles.primary } },
            }),
          );
        }}
        onReset={() => onChange(patchTheme(doc, { buttonStyles: DEFAULT_THEME_TOKENS.buttonStyles }))}
      />

      <StyleFamilySection
        title="Input styles"
        family="inputStyles"
        addLabel="Add input style"
        doc={doc}
        openStyle={openStyle}
        onOpen={setOpenStyle}
        onChange={onChange}
        summary={(name) => {
          const spec = doc.theme.inputStyles[name];
          return spec ? colorTokenLabel(spec.backgroundToken) : "";
        }}
        onAdd={() => {
          const key = nextStyleKey(doc.theme.inputStyles, "style");
          onChange(
            patchTheme(doc, {
              inputStyles: { ...doc.theme.inputStyles, [key]: { ...DEFAULT_THEME_TOKENS.inputStyles.input } },
            }),
          );
        }}
        onReset={() => onChange(patchTheme(doc, { inputStyles: DEFAULT_THEME_TOKENS.inputStyles }))}
      />

      <StyleFamilySection
        title="Card styles"
        family="cardStyles"
        addLabel="Add card style"
        doc={doc}
        openStyle={openStyle}
        onOpen={setOpenStyle}
        onChange={onChange}
        summary={(name) => {
          const spec = doc.theme.cardStyles[name];
          return spec ? `${spec.radius}px · ${colorTokenLabel(spec.backgroundToken)}` : "";
        }}
        onAdd={() => {
          const key = nextStyleKey(doc.theme.cardStyles, "style");
          onChange(
            patchTheme(doc, {
              cardStyles: { ...doc.theme.cardStyles, [key]: { ...DEFAULT_THEME_TOKENS.cardStyles.cardFace } },
            }),
          );
        }}
        onReset={() => onChange(patchTheme(doc, { cardStyles: DEFAULT_THEME_TOKENS.cardStyles }))}
      />
    </>
  );
}

function StyleFamilySection({
  title,
  family,
  addLabel,
  doc,
  openStyle,
  onOpen,
  onChange,
  summary,
  onAdd,
  onReset,
}: {
  title: string;
  family: StyleFamily;
  addLabel: string;
  doc: PopupDocument;
  openStyle: { family: StyleFamily; name: string } | null;
  onOpen: (next: { family: StyleFamily; name: string } | null) => void;
  onChange: (doc: PopupDocument) => void;
  summary: (name: string) => string;
  onAdd: () => void;
  onReset: () => void;
}) {
  const names = Object.keys(doc.theme[family]);
  return (
    <PanelSection
      title={title}
      action={
        <Button variant="ghost" onClick={onReset} aria-label={`Reset to brand ${title.toLowerCase()}`} title={`Reset to brand ${title.toLowerCase()}`}>
          Reset
        </Button>
      }
    >
      {names.map((name) => {
        const open = openStyle?.family === family && openStyle.name === name;
        return (
          <div key={name}>
            <button
              type="button"
              className={["ep-ui-style-row", open ? "is-on" : ""].filter(Boolean).join(" ")}
              onClick={() => onOpen(open ? null : { family, name })}
            >
              <span>{colorTokenLabel(name)}</span>
              <span className="ep-ui-style-row__meta">{summary(name)}</span>
            </button>
            {open ? <SharedStyleEditor doc={doc} family={family} name={name} onChange={onChange} /> : null}
          </div>
        );
      })}
      <AddColorButton onClick={onAdd}>{addLabel}</AddColorButton>
    </PanelSection>
  );
}
