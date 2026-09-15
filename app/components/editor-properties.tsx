import { useMemo, useRef, useState } from "react";
import type { ElementNode, Len, PopupDocument, StyleBlock } from "@email-popup/schema";
import { Button, EmptyState, Field, GameConfigForm, PanelSection, Select as UiSelect, TextInput, ColorTokenSelect } from "@email-popup/editor-ui";
import { editorGame, mergeGameConfig } from "@email-popup/games";
import {
  activeStyle,
  contentPropKeys,
  documentAssetIds,
  editorGameSelectOptions,
  patchProps,
  patchSharedStyle,
  patchStyle,
  patchStyleRef,
  patchVisibility,
  replaceGameId,
  resolvedSharedStyle,
  sectionCounts,
  sharedStyleNames,
  sharedStyleOthers,
  type StyleFamily,
  type StyleScope,
} from "../lib/editor-properties";

const UNITS: Len["unit"][] = ["px", "rem", "%", "vw", "vh", "auto"];
const ANIMS: NonNullable<StyleBlock["animation"]>["style"][] = [
  "none",
  "fade",
  "fade_up",
  "fade_down",
  "slide_up",
  "slide_down",
  "slide_left",
  "slide_right",
  "zoom_in",
  "pop",
];

export function EditorProperties({
  doc,
  node,
  onChange,
  rewardOptions = [],
}: {
  doc: PopupDocument;
  node: ElementNode;
  onChange: (doc: PopupDocument) => void;
  rewardOptions?: Array<{ value: string; label: string }>;
}) {
  const [scope, setScope] = useState<StyleScope>("all");
  const [editShared, setEditShared] = useState(false);
  const counts = sectionCounts(node);
  const style = activeStyle(node, scope);
  const resolved = resolvedSharedStyle(node);
  const others = resolved ? sharedStyleOthers(doc, resolved.family, resolved.name, node.id) : 0;
  const names = sharedStyleNames(doc, node.type);
  const colorMap = doc.theme.colors;
  const colors = Object.keys(colorMap);

  const set = (patch: Partial<StyleBlock>) => onChange(patchStyle(doc, node.id, patch, scope));

  const sections = useMemo(
    () =>
      [
        ["content", "Content", counts.content],
        ["styles", "Styles", counts.styles],
        ["position", "Position", counts.position],
        ["layout", "Layout", counts.layout],
        ["size", "Size", counts.size],
        ["spacing", "Padding and Margin", counts.spacing],
        ["border", "Border and Rounded corners", counts.border],
        ["background", "Background", counts.background],
        ["animation", "Animation", counts.animation],
        ["visibility", "Visibility", counts.visibility],
        ["css", "Edit CSS", counts.css],
      ] as const,
    [counts],
  );

  return (
    <div className="ep-editor__props">
      <Field label="Styles apply to">
        <UiSelect value={scope} onChange={(event) => setScope(event.target.value as StyleScope)}>
          <option value="all">All screen sizes</option>
          <option value="mobile">Mobile only</option>
        </UiSelect>
      </Field>
      {sections.map(([key, label, count]) => (
        <PanelSection
          key={key}
          title={key === "css" ? "Edit CSS" : label}
          count={count}
          defaultOpen={key === "content" || key === "styles"}
        >
              {key === "content" ? (
                <ContentFields
                  node={node}
                  doc={doc}
                  onChange={onChange}
                  rewardOptions={rewardOptions}
                />
              ) : null}
              {key === "styles" ? (
                <>
                  <Field label="Shared style">
                    <UiSelect
                      value={node.styleRef || ""}
                      onChange={(event) => onChange(patchStyleRef(doc, node.id, event.target.value))}
                    >
                      <option value="">None</option>
                      {names.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </UiSelect>
                  </Field>
                  <p className="ep-editor__muted">Used by {others} other elements</p>
                  <Button
                    disabled={!resolved}
                    disabledReason="Assign a shared style first"
                    onClick={() => setEditShared(true)}
                  >
                    Edit shared style
                  </Button>
                  <Button onClick={() => setEditShared(false)}>
                    Edit just this element
                  </Button>
                  <p className="ep-editor__muted">
                    {editShared
                      ? `Used by ${others} other elements`
                      : "Override styles for this element only"}
                  </p>
                  {editShared && resolved ? (
                    <SharedStyleEditor
                      doc={doc}
                      family={resolved.family}
                      name={resolved.name}
                      onChange={onChange}
                    />
                  ) : null}
                </>
              ) : null}
              {key === "position" ? (
                <>
                  <Field label="Position">
                    <UiSelect
                      value={style.position || "default"}
                      onChange={(event) =>
                        set({ position: event.target.value as NonNullable<StyleBlock["position"]> })
                      }
                    >
                      <option value="default">Default</option>
                      <option value="absolute">Absolute</option>
                      <option value="relative">Relative</option>
                    </UiSelect>
                  </Field>
                  {style.position && style.position !== "default" ? (
                    <BoxFields
                      value={style.inset}
                      onChange={(inset) => set({ inset })}
                    />
                  ) : null}
                </>
              ) : null}
              {key === "layout" ? (
                <>
                  <Select
                    label="Direction"
                    value={style.layout?.direction || "column"}
                    options={["row", "column", "row-reverse", "column-reverse"]}
                    onChange={(direction) =>
                      set({
                        layout: {
                          direction: direction as NonNullable<StyleBlock["layout"]>["direction"],
                          alignMain: style.layout?.alignMain || "start",
                          alignCross: style.layout?.alignCross || "stretch",
                          gap: style.layout?.gap,
                          wrap: style.layout?.wrap ?? false,
                          overflow: style.layout?.overflow || "visible",
                        },
                      })
                    }
                  />
                  <Select
                    label="Main-axis align"
                    value={style.layout?.alignMain || "start"}
                    options={["start", "center", "end", "space-between", "space-around"]}
                    onChange={(alignMain) =>
                      set({
                        layout: {
                          direction: style.layout?.direction || "column",
                          alignMain: alignMain as NonNullable<StyleBlock["layout"]>["alignMain"],
                          alignCross: style.layout?.alignCross || "stretch",
                          gap: style.layout?.gap,
                          wrap: style.layout?.wrap ?? false,
                          overflow: style.layout?.overflow || "visible",
                        },
                      })
                    }
                  />
                  <Select
                    label="Cross-axis align"
                    value={style.layout?.alignCross || "stretch"}
                    options={["start", "center", "end", "stretch"]}
                    onChange={(alignCross) =>
                      set({
                        layout: {
                          direction: style.layout?.direction || "column",
                          alignMain: style.layout?.alignMain || "start",
                          alignCross: alignCross as NonNullable<StyleBlock["layout"]>["alignCross"],
                          gap: style.layout?.gap,
                          wrap: style.layout?.wrap ?? false,
                          overflow: style.layout?.overflow || "visible",
                        },
                      })
                    }
                  />
                  <LenField label="Gap" value={style.layout?.gap} onChange={(gap) =>
                    set({
                      layout: {
                        direction: style.layout?.direction || "column",
                        alignMain: style.layout?.alignMain || "start",
                        alignCross: style.layout?.alignCross || "stretch",
                        gap,
                        wrap: style.layout?.wrap ?? false,
                        overflow: style.layout?.overflow || "visible",
                      },
                    })
                  } />
                  <label>
                    <input
                      type="checkbox"
                      checked={style.layout?.wrap ?? false}
                      onChange={(event) =>
                        set({
                          layout: {
                            direction: style.layout?.direction || "column",
                            alignMain: style.layout?.alignMain || "start",
                            alignCross: style.layout?.alignCross || "stretch",
                            gap: style.layout?.gap,
                            wrap: event.target.checked,
                            overflow: style.layout?.overflow || "visible",
                          },
                        })
                      }
                    />
                    Wrap
                  </label>
                  <Select
                    label="Overflow"
                    value={style.layout?.overflow || "visible"}
                    options={["visible", "hidden"]}
                    onChange={(overflow) =>
                      set({
                        layout: {
                          direction: style.layout?.direction || "column",
                          alignMain: style.layout?.alignMain || "start",
                          alignCross: style.layout?.alignCross || "stretch",
                          gap: style.layout?.gap,
                          wrap: style.layout?.wrap ?? false,
                          overflow: overflow as "visible" | "hidden",
                        },
                      })
                    }
                  />
                </>
              ) : null}
              {key === "size" ? (
                <>
                  {(["width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight"] as const).map((field) => (
                    <LenField
                      key={field}
                      label={field}
                      value={style.size?.[field]}
                      onChange={(len) => set({ size: { ...style.size, [field]: len } })}
                    />
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      checked={style.size?.grow ?? false}
                      onChange={(event) => set({ size: { ...style.size, grow: event.target.checked } })}
                    />
                    Grow
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={style.size?.shrink ?? false}
                      onChange={(event) => set({ size: { ...style.size, shrink: event.target.checked } })}
                    />
                    Shrink
                  </label>
                </>
              ) : null}
              {key === "spacing" ? (
                <>
                  <p>Padding</p>
                  <BoxFields value={style.padding} onChange={(padding) => set({ padding })} />
                  <p>Margin</p>
                  <BoxFields value={style.margin} onChange={(margin) => set({ margin })} />
                </>
              ) : null}
              {key === "border" ? (
                <>
                  <label>
                    Width
                    <input
                      type="number"
                      value={style.border?.width ?? 0}
                      onChange={(event) =>
                        set({
                          border: {
                            width: Number(event.target.value),
                            token: style.border?.token || colors[0] || "text",
                            style: style.border?.style || "solid",
                          },
                        })
                      }
                    />
                  </label>
                  <ColorTokenSelect
                    label="Color"
                    value={style.border?.token || colors[0] || "text"}
                    colors={colorMap}
                    onChange={(token) =>
                      set({
                        border: {
                          width: style.border?.width ?? 1,
                          token,
                          style: style.border?.style || "solid",
                        },
                      })
                    }
                  />
                  <Select
                    label="Style"
                    value={style.border?.style || "solid"}
                    options={["solid", "dashed"]}
                    onChange={(line) =>
                      set({
                        border: {
                          width: style.border?.width ?? 1,
                          token: style.border?.token || colors[0] || "text",
                          style: line as "solid" | "dashed",
                        },
                      })
                    }
                  />
                  {(["tl", "tr", "br", "bl"] as const).map((corner) => (
                    <label key={corner}>
                      {corner}
                      <input
                        type="number"
                        value={style.radius?.[corner] ?? 0}
                        onChange={(event) =>
                          set({
                            radius: {
                              tl: style.radius?.tl ?? 0,
                              tr: style.radius?.tr ?? 0,
                              br: style.radius?.br ?? 0,
                              bl: style.radius?.bl ?? 0,
                              [corner]: Number(event.target.value),
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </>
              ) : null}
              {key === "background" ? (
                <BackgroundFields
                  value={style.background}
                  colors={colorMap}
                  library={documentAssetIds(doc)}
                  onChange={(background) => set({ background })}
                />
              ) : null}
              {key === "animation" ? (
                <>
                  <Select
                    label="Style"
                    value={style.animation?.style || "fade_up"}
                    options={ANIMS}
                    onChange={(name) =>
                      set({
                        animation: {
                          style: name as NonNullable<StyleBlock["animation"]>["style"],
                          durationMs: style.animation?.durationMs ?? 400,
                          delayMs: style.animation?.delayMs ?? 0,
                        },
                      })
                    }
                  />
                  <label>
                    Duration ms
                    <input
                      type="number"
                      value={style.animation?.durationMs ?? 400}
                      onChange={(event) =>
                        set({
                          animation: {
                            style: style.animation?.style || "fade_up",
                            durationMs: Number(event.target.value),
                            delayMs: style.animation?.delayMs ?? 0,
                          },
                        })
                      }
                    />
                  </label>
                  <label>
                    Delay ms
                    <input
                      type="number"
                      value={style.animation?.delayMs ?? 0}
                      onChange={(event) =>
                        set({
                          animation: {
                            style: style.animation?.style || "fade_up",
                            durationMs: style.animation?.durationMs ?? 400,
                            delayMs: Number(event.target.value),
                          },
                        })
                      }
                    />
                  </label>
                </>
              ) : null}
              {key === "visibility" ? (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={node.visibility?.mobile !== false}
                      onChange={(event) =>
                        onChange(
                          patchVisibility(doc, node.id, {
                            mobile: event.target.checked,
                            desktop: node.visibility?.desktop !== false,
                          }),
                        )
                      }
                    />
                    Mobile
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={node.visibility?.desktop !== false}
                      onChange={(event) =>
                        onChange(
                          patchVisibility(doc, node.id, {
                            mobile: node.visibility?.mobile !== false,
                            desktop: event.target.checked,
                          }),
                        )
                      }
                    />
                    Desktop
                  </label>
                </>
              ) : null}
              {key === "css" ? (
                <textarea
                  aria-label="Custom CSS"
                  value={style.customCss || ""}
                  onChange={(event) => set({ customCss: event.target.value })}
                  rows={6}
                />
              ) : null}
        </PanelSection>
      ))}
    </div>
  );
}

function ContentFields({
  node,
  doc,
  onChange,
  rewardOptions = [],
}: {
  node: ElementNode;
  doc: PopupDocument;
  onChange: (doc: PopupDocument) => void;
  rewardOptions?: Array<{ value: string; label: string }>;
}) {
  const keys = contentPropKeys(node.type);
  const textType = keys.includes("content") && keys.includes("expressionsEnabled");
  return (
    <>
      {keys.map((key) => {
        const value = node.props[key];
        if (key === "expressionsEnabled") {
          return (
            <label key={key} className="ep-editor__check">
              <input
                type="checkbox"
                checked={Boolean(value)}
                onChange={(event) => onChange(patchProps(doc, node.id, key, event.target.checked))}
              />
              {"<>"} expressions
            </label>
          );
        }
        if (typeof value === "boolean" || key === "required" || key === "randomizeChildren" || key === "multiSelect" || key === "defaultChecked" || key === "requireExplicitCheckbox") {
          return (
            <label key={key} className="ep-editor__check">
              <input
                type="checkbox"
                checked={Boolean(node.props[key])}
                onChange={(event) => onChange(patchProps(doc, node.id, key, event.target.checked))}
              />
              {key}
            </label>
          );
        }
        if (key === "assetId") {
          return (
            <AssetPicker
              key={key}
              assetId={String(value || "")}
              library={documentAssetIds(doc)}
              onChange={(assetId) => onChange(patchProps(doc, node.id, key, assetId))}
            />
          );
        }
        if (key === "gameId") {
          const current = String(value || "");
          return (
            <Field key={key} label="Game">
              <UiSelect
                value={current}
                onChange={(event) => onChange(replaceGameId(doc, node.id, event.target.value))}
              >
                {editorGameSelectOptions(current).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </UiSelect>
            </Field>
          );
        }
        if (key === "field") {
          return (
            <Select
              key={key}
              label="field"
              value={String(value || "full")}
              options={["first", "last", "full"]}
              onChange={(next) => onChange(patchProps(doc, node.id, key, next))}
            />
          );
        }
        if (key === "format") {
          return (
            <Select
              key={key}
              label="format"
              value={String(value || "MM/DD")}
              options={["MM/DD", "MM/DD/YYYY"]}
              onChange={(next) => onChange(patchProps(doc, node.id, key, next))}
            />
          );
        }
        if (key === "channel") {
          return (
            <Select
              key={key}
              label="channel"
              value={String(value || "email")}
              options={["email", "sms"]}
              onChange={(next) => onChange(patchProps(doc, node.id, key, next))}
            />
          );
        }
        return (
          <label key={key}>
            {key}
            <input
              value={value == null ? "" : String(value)}
              onChange={(event) =>
                onChange(
                  patchProps(
                    doc,
                    node.id,
                    key,
                    key === "size" || key === "durationMinutes" ? Number(event.target.value) : event.target.value,
                  ),
                )
              }
            />
          </label>
        );
      })}
      {textType ? (
        <details>
          <summary>
            <a href="#expressions">How to use expressions</a>
          </summary>
          <p id="expressions" className="ep-editor__muted">
            Turn on {"<>"} expressions, then type {"{{prize}}"} where you want the winning slice
            label. After someone spins, {"{{prize}}"} becomes that label, for example 20% OFF. Use it
            on heading or body text, not on buttons. If the slice is already named 10% OFF, write
            {"{{prize}} on your first order"} rather than {"{{prize}} off ..."} so the sentence does
            not read "OFF off".
          </p>
        </details>
      ) : null}
      {node.type === "game" ? (
        <GameOutcomeFields
          node={node}
          doc={doc}
          onChange={onChange}
          rewardOptions={rewardOptions}
        />
      ) : null}
    </>
  );
}

function GameOutcomeFields({
  node,
  doc,
  onChange,
  rewardOptions = [],
}: {
  node: ElementNode;
  doc: PopupDocument;
  onChange: (doc: PopupDocument) => void;
  rewardOptions?: Array<{ value: string; label: string }>;
}) {
  const game = editorGame(String(node.props.gameId || ""));
  if (!game) return null;
  const config = mergeGameConfig(game.defaultConfig, node.props.config);
  return (
    <>
      <p className="ep-editor__muted">
        Win probability controls which slice the wheel lands on. Visitors receive a code only when
        that slice Reward is a saved shop reward, or when the campaign Reward step has one. Typing
        20% as text does not issue a discount.
      </p>
      <GameConfigForm
        schema={game.configSchema}
        value={config}
        colors={doc.theme.colors}
        rewardOptions={rewardOptions}
        onChange={(next) => onChange(patchProps(doc, node.id, "config", next))}
      />
    </>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <UiSelect value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </UiSelect>
    </Field>
  );
}

function LenField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Len | undefined;
  onChange: (value: Len) => void;
}) {
  const unit = value?.unit || "px";
  return (
    <Field label={label}>
      <span className="ep-editor__len">
        <TextInput
          type="number"
          disabled={unit === "auto"}
          value={unit === "auto" ? 0 : (value?.value ?? 0)}
          onChange={(event) => onChange({ value: Number(event.target.value), unit })}
        />
        <UiSelect
          value={unit}
          onChange={(event) => onChange({ value: value?.value ?? 0, unit: event.target.value as Len["unit"] })}
        >
          {UNITS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </UiSelect>
      </span>
    </Field>
  );
}

function BoxFields({
  value,
  onChange,
}: {
  value: StyleBlock["padding"];
  onChange: (value: NonNullable<StyleBlock["padding"]>) => void;
}) {
  const sides = ["top", "right", "bottom", "left"] as const;
  const setAll = (len: Len) => onChange({ top: len, right: len, bottom: len, left: len });
  return (
    <div>
      <LenField label="all" value={value?.top} onChange={setAll} />
      {sides.map((side) => (
        <LenField
          key={side}
          label={side}
          value={value?.[side]}
          onChange={(len) => onChange({ ...value, [side]: len })}
        />
      ))}
    </div>
  );
}

function BackgroundFields({
  value,
  colors,
  library,
  onChange,
}: {
  value: StyleBlock["background"];
  colors: Record<string, string>;
  library: string[];
  onChange: (value: NonNullable<StyleBlock["background"]>) => void;
}) {
  const kind = value?.kind || "none";
  const tokens = Object.keys(colors);
  return (
    <>
      <div>
        {(["none", "color", "gradient", "image"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={kind === tab ? "is-on" : undefined}
            onClick={() => {
              if (tab === "none") onChange({ kind: "none" });
              if (tab === "color") onChange({ kind: "color", token: tokens[0] || "background" });
              if (tab === "gradient") {
                onChange({
                  kind: "gradient",
                  angle: 180,
                  stops: [
                    { token: tokens[0] || "background", at: 0 },
                    { token: tokens[1] || tokens[0] || "text", at: 100 },
                  ],
                });
              }
              if (tab === "image") onChange({ kind: "image", assetId: "", fit: "cover", posX: 50, posY: 50 });
            }}
          >
            {tab === "none" ? "None" : tab === "color" ? "Color" : tab === "gradient" ? "Gradient" : "Image"}
          </button>
        ))}
      </div>
      {kind === "color" && value?.kind === "color" ? (
        <>
          <ColorTokenSelect
            label="Color"
            value={value.token}
            colors={colors}
            onChange={(token) => onChange({ ...value, token })}
          />
          <label>
            Opacity
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={value.opacity ?? 1}
              onChange={(event) => onChange({ ...value, opacity: Number(event.target.value) })}
            />
          </label>
        </>
      ) : null}
      {kind === "gradient" && value?.kind === "gradient" ? (
        <>
          <label>
            Angle
            <input
              type="number"
              value={value.angle}
              onChange={(event) => onChange({ ...value, angle: Number(event.target.value) })}
            />
          </label>
          {value.stops.map((stop, index) => (
            <ColorTokenSelect
              key={index}
              label={`Stop ${index + 1}`}
              value={stop.token}
              colors={colors}
              onChange={(token) => {
                const stops = value.stops.slice();
                stops[index] = { ...stop, token };
                onChange({ ...value, stops });
              }}
            />
          ))}
        </>
      ) : null}
      {kind === "image" && value?.kind === "image" ? (
        <>
          <AssetPicker
            assetId={value.assetId}
            library={library}
            onChange={(assetId) => onChange({ ...value, assetId })}
          />
          <Select
            label="Fit"
            value={value.fit}
            options={["cover", "contain"]}
            onChange={(fit) => onChange({ ...value, fit: fit as "cover" | "contain" })}
          />
          <p>Position</p>
          <div className="ep-editor__nine">
            {[0, 50, 100].flatMap((posY) =>
              [0, 50, 100].map((posX) => (
                <button
                  key={`${posX}-${posY}`}
                  type="button"
                  className={value.posX === posX && value.posY === posY ? "is-on" : undefined}
                  onClick={() => onChange({ ...value, posX, posY })}
                />
              )),
            )}
          </div>
        </>
      ) : null}
    </>
  );
}

function AssetPicker({
  assetId,
  library,
  onChange,
}: {
  assetId: string;
  library: string[];
  onChange: (assetId: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <label>
        Upload
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => onChange(String(reader.result || ""));
            reader.readAsDataURL(file);
          }}
        />
      </label>
      <details>
        <summary>Library</summary>
        {library.length === 0 ? (
          <EmptyState
            sentence="No images in this popup yet."
            action="Upload"
            onAction={() => fileRef.current?.click()}
          />
        ) : (
          library.map((item) => (
            <button
              key={item.slice(0, 80)}
              type="button"
              className={item === assetId ? "is-on" : undefined}
              onClick={() => onChange(item)}
            >
              {item.startsWith("data:") ? "Uploaded image" : item}
            </button>
          ))
        )}
      </details>
    </div>
  );
}

export function SharedStyleEditor({
  doc,
  family,
  name,
  onChange,
}: {
  doc: PopupDocument;
  family: StyleFamily;
  name: string;
  onChange: (doc: PopupDocument) => void;
}) {
  const colorMap = doc.theme.colors;
  const textNames = Object.keys(doc.theme.textStyles);
  const patch = (next: Record<string, unknown>) => onChange(patchSharedStyle(doc, family, name, next));
  if (family === "textStyles") {
    const spec = doc.theme.textStyles[name];
    if (!spec) return <p className="ep-editor__muted">Unknown text style.</p>;
    return (
      <>
        <Select
          label="Font"
          value={spec.fontRef}
          options={["display", "body"]}
          onChange={(fontRef) => patch({ fontRef })}
        />
        <label>
          Size
          <input type="number" value={spec.size} onChange={(event) => patch({ size: Number(event.target.value) })} />
        </label>
        <label>
          Weight
          <input type="number" value={spec.weight} onChange={(event) => patch({ weight: Number(event.target.value) })} />
        </label>
        <label>
          Line height
          <input
            type="number"
            step={0.05}
            value={spec.lineHeight}
            onChange={(event) => patch({ lineHeight: Number(event.target.value) })}
          />
        </label>
        <ColorTokenSelect
          label="Color"
          value={spec.colorToken}
          colors={colorMap}
          onChange={(colorToken) => patch({ colorToken })}
        />
      </>
    );
  }
  if (family === "buttonStyles") {
    const spec = doc.theme.buttonStyles[name];
    if (!spec) return <p className="ep-editor__muted">Unknown button style.</p>;
    return (
      <>
        <Select label="Text style" value={spec.textStyle} options={textNames} onChange={(textStyle) => patch({ textStyle })} />
        <ColorTokenSelect
          label="Background"
          value={spec.backgroundToken}
          colors={colorMap}
          onChange={(backgroundToken) => patch({ backgroundToken })}
        />
        <ColorTokenSelect
          label="Foreground"
          value={spec.foregroundToken}
          colors={colorMap}
          onChange={(foregroundToken) => patch({ foregroundToken })}
        />
        <label>
          Radius
          <input type="number" value={spec.radius} onChange={(event) => patch({ radius: Number(event.target.value) })} />
        </label>
      </>
    );
  }
  if (family === "inputStyles") {
    const spec = doc.theme.inputStyles[name];
    if (!spec) return <p className="ep-editor__muted">Unknown input style.</p>;
    return (
      <>
        <ColorTokenSelect
          label="Background"
          value={spec.backgroundToken}
          colors={colorMap}
          onChange={(backgroundToken) => patch({ backgroundToken })}
        />
        <ColorTokenSelect
          label="Border"
          value={spec.borderToken}
          colors={colorMap}
          onChange={(borderToken) => patch({ borderToken })}
        />
      </>
    );
  }
  const spec = doc.theme.cardStyles[name];
  if (!spec) return <p className="ep-editor__muted">Unknown card style.</p>;
  return (
    <>
      <ColorTokenSelect
        label="Background"
        value={spec.backgroundToken}
        colors={colorMap}
        onChange={(backgroundToken) => patch({ backgroundToken })}
      />
      <label>
        Radius
        <input type="number" value={spec.radius} onChange={(event) => patch({ radius: Number(event.target.value) })} />
      </label>
    </>
  );
}
