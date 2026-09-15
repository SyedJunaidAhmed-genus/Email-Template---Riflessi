import type { ElementNode, PopupDocument, StyleBlock } from "@email-popup/schema";
import { editorGame, GAME_IDS } from "@email-popup/games";
import { updateDocumentElement } from "./editor-tree.ts";

export type StyleScope = "all" | "mobile";

export function countCssRules(block: string | undefined): number {
  if (!block?.trim()) return 0;
  return block
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean).length;
}

export function styleRefOthers(doc: PopupDocument, styleRef: string | undefined, exceptId: string): number {
  if (!styleRef) return 0;
  let count = 0;
  const walk = (node: ElementNode) => {
    if (node.id !== exceptId && node.styleRef === styleRef) count += 1;
    for (const child of node.children ?? []) walk(child);
  };
  walk(doc.shell);
  for (const step of doc.steps) walk(step.content);
  return count;
}

function definedCount(value: object | undefined): number {
  if (!value) return 0;
  return Object.values(value).filter((item) => item !== undefined && item !== "").length;
}

export function sectionCounts(node: ElementNode): Record<string, number> {
  const style = node.style ?? {};
  const contentKeys = contentPropKeys(node.type);
  const content = contentKeys.filter((key) => {
    const value = node.props[key];
    return value !== undefined && value !== "" && value !== false;
  }).length;
  return {
    content,
    styles: node.styleRef ? 1 : 0,
    position: (style.position && style.position !== "default" ? 1 : 0) + definedCount(style.inset),
    layout: definedCount(style.layout),
    size: definedCount(style.size),
    spacing: definedCount(style.padding) + definedCount(style.margin),
    border: (style.border ? 1 : 0) + (style.radius ? 1 : 0),
    background: style.background && style.background.kind !== "none" ? 1 : 0,
    animation: style.animation ? 1 : 0,
    visibility: node.visibility ? 1 : 0,
    css: countCssRules(style.customCss),
  };
}

export function contentPropKeys(type: string): string[] {
  switch (type) {
    case "randomized_container":
      return ["randomizeChildren"];
    case "heading1":
    case "heading2":
    case "text":
    case "inline_text":
      return ["content", "expressionsEnabled"];
    case "image":
      return ["assetId", "alt"];
    case "icon":
      return ["name", "size"];
    case "countdown":
      return ["endsAt", "durationMinutes", "expiredText"];
    case "button":
    case "plain_button":
      return ["label", "leftIcon", "rightIcon", "expressionsEnabled"];
    case "submit_button":
      return ["label", "leftIcon", "rightIcon", "submitsForm", "expressionsEnabled"];
    case "form":
      return ["id"];
    case "input_name":
      return ["field", "placeholder", "required", "errorEmpty"];
    case "input_email":
      return ["placeholder", "required", "errorEmpty", "errorInvalid"];
    case "input_phone":
      return ["placeholder", "required", "defaultCountry", "errorEmpty", "errorInvalid"];
    case "input_birthday":
      return ["format", "required"];
    case "checkbox":
      return ["label", "required", "defaultChecked", "propertyKey"];
    case "consent_block":
      return ["channel", "requireExplicitCheckbox"];
    case "choice_group":
      return ["questionKey", "questionText", "multiSelect"];
    case "choice":
      return ["label", "value"];
    case "game":
      return ["gameId"];
    default:
      return [];
  }
}

export function sharedStyleNames(doc: PopupDocument, type: string): string[] {
  const theme = doc.theme;
  if (type === "button" || type === "submit_button" || type === "plain_button") {
    return Object.keys(theme.buttonStyles);
  }
  if (type.startsWith("input_")) return Object.keys(theme.inputStyles);
  if (type === "container" || type === "form") return Object.keys(theme.cardStyles);
  if (
    type === "heading1" ||
    type === "heading2" ||
    type === "text" ||
    type === "inline_text"
  ) {
    return Object.keys(theme.textStyles);
  }
  return [];
}

export function activeStyle(node: ElementNode, scope: StyleScope): StyleBlock {
  if (scope === "mobile") {
    return { ...node.style, ...(node.style.responsive?.mobile ?? {}) };
  }
  return node.style;
}

export function patchStyle(
  doc: PopupDocument,
  id: string,
  patch: Partial<StyleBlock>,
  scope: StyleScope,
): PopupDocument {
  return updateDocumentElement(doc, id, (node) => {
    if (scope === "mobile") {
      return {
        ...node,
        style: {
          ...node.style,
          responsive: {
            ...node.style.responsive,
            mobile: { ...node.style.responsive?.mobile, ...patch },
          },
        },
      };
    }
    return { ...node, style: { ...node.style, ...patch } };
  });
}

export function patchProps(
  doc: PopupDocument,
  id: string,
  key: string,
  value: unknown,
): PopupDocument {
  return updateDocumentElement(doc, id, (node) => ({
    ...node,
    props: { ...node.props, [key]: value },
  }));
}

export function editorGameSelectOptions(currentId = ""): Array<{ value: string; label: string }> {
  const ids = [...GAME_IDS] as string[];
  if (currentId && !ids.includes(currentId)) ids.unshift(currentId);
  return ids.map((id) => ({
    value: id,
    label: editorGame(id)?.meta.name || id,
  }));
}

export function replaceGameId(doc: PopupDocument, id: string, gameId: string): PopupDocument {
  return updateDocumentElement(doc, id, (node) => {
    if (node.type !== "game") return node;
    if (String(node.props.gameId || "") === gameId) return node;
    const raw = editorGame(gameId)?.defaultConfig;
    const config =
      raw && typeof raw === "object"
        ? (JSON.parse(JSON.stringify(raw)) as Record<string, unknown>)
        : {};
    return { ...node, props: { ...node.props, gameId, config } };
  });
}

export function patchStyleRef(doc: PopupDocument, id: string, styleRef: string): PopupDocument {
  return updateDocumentElement(doc, id, (node) => ({
    ...node,
    styleRef: styleRef || undefined,
  }));
}

export function documentAssetIds(doc: PopupDocument): string[] {
  const ids = new Set<string>();
  const take = (node: ElementNode) => {
    if (typeof node.props.assetId === "string" && node.props.assetId) ids.add(node.props.assetId);
    const bg = node.style.background;
    if (bg?.kind === "image" && bg.assetId) ids.add(bg.assetId);
    const mobileBg = node.style.responsive?.mobile?.background;
    if (mobileBg?.kind === "image" && mobileBg.assetId) ids.add(mobileBg.assetId);
    for (const child of node.children ?? []) take(child);
  };
  take(doc.shell);
  for (const step of doc.steps) take(step.content);
  return [...ids];
}

export function patchVisibility(
  doc: PopupDocument,
  id: string,
  visibility: { mobile: boolean; desktop: boolean },
): PopupDocument {
  return updateDocumentElement(doc, id, (node) => ({ ...node, visibility }));
}

export type StyleFamily = "textStyles" | "buttonStyles" | "inputStyles" | "cardStyles";

export function styleFamilyForType(type: string): StyleFamily | null {
  if (type === "button" || type === "submit_button" || type === "plain_button") return "buttonStyles";
  if (type.startsWith("input_")) return "inputStyles";
  if (type === "container" || type === "form") return "cardStyles";
  if (type === "heading1" || type === "heading2" || type === "text" || type === "inline_text") {
    return "textStyles";
  }
  return null;
}

export function defaultSharedName(type: string): string | null {
  if (type === "heading1") return "heading1";
  if (type === "heading2") return "heading2";
  if (type === "text" || type === "inline_text") return "body";
  if (type === "plain_button") return "plain";
  if (type === "button" || type === "submit_button") return "primary";
  if (type.startsWith("input_")) return "input";
  return null;
}

export function resolvedSharedStyle(node: ElementNode): { family: StyleFamily; name: string } | null {
  const family = styleFamilyForType(node.type);
  if (!family) return null;
  const name = node.styleRef || defaultSharedName(node.type);
  if (!name) return null;
  return { family, name };
}

export function sharedStyleOthers(
  doc: PopupDocument,
  family: StyleFamily,
  name: string,
  exceptId: string,
): number {
  let count = 0;
  const walk = (node: ElementNode) => {
    const resolved = resolvedSharedStyle(node);
    if (node.id !== exceptId && resolved?.family === family && resolved.name === name) count += 1;
    for (const child of node.children ?? []) walk(child);
  };
  walk(doc.shell);
  for (const step of doc.steps) walk(step.content);
  return count;
}

export function patchSharedStyle(
  doc: PopupDocument,
  family: StyleFamily,
  name: string,
  patch: Record<string, unknown>,
): PopupDocument {
  const bag = { ...doc.theme[family] } as Record<string, Record<string, unknown>>;
  const current = bag[name] ?? {};
  bag[name] = { ...current, ...patch };
  return { ...doc, theme: { ...doc.theme, [family]: bag } };
}
