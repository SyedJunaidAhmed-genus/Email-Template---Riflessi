import type { ElementNode, ElementType, PopupDocument } from "@email-popup/schema";

const CONTENT_TYPES = new Set(["heading1", "heading2", "text", "inline_text"]);
const LABEL_TYPES = new Set(["button", "submit_button", "plain_button"]);

export type LayerRow = {
  id: string;
  type: string;
  name: string;
  depth: number;
  region: "shell" | "step";
};

export function textPropKey(type: string): "content" | "label" | null {
  if (CONTENT_TYPES.has(type)) return "content";
  if (LABEL_TYPES.has(type)) return "label";
  return null;
}

export function isTextElement(type: string): boolean {
  return textPropKey(type) !== null;
}

export function elementLabel(node: ElementNode): string {
  if (node.name) return node.name;
  const key = textPropKey(node.type);
  if (key && typeof node.props[key] === "string" && node.props[key]) return String(node.props[key]);
  if (typeof node.props.content === "string" && node.props.content) return node.props.content;
  if (typeof node.props.label === "string" && node.props.label) return node.props.label;
  return node.type;
}

function collect(node: ElementNode, region: LayerRow["region"], depth: number, rows: LayerRow[]): void {
  rows.push({ id: node.id, type: node.type, name: elementLabel(node), depth, region });
  for (const child of node.children ?? []) collect(child, region, depth + 1, rows);
}

export function layerRows(doc: PopupDocument, stepId: string): LayerRow[] {
  const rows: LayerRow[] = [];
  collect(doc.shell, "shell", 0, rows);
  const step = doc.steps.find((item) => item.id === stepId);
  if (step) collect(step.content, "step", 0, rows);
  return rows;
}

export function findElement(node: ElementNode, id: string): ElementNode | null {
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findElement(child, id);
    if (found) return found;
  }
  return null;
}

export function findInDocument(doc: PopupDocument, id: string): ElementNode | null {
  const inShell = findElement(doc.shell, id);
  if (inShell) return inShell;
  for (const step of doc.steps) {
    const found = findElement(step.content, id);
    if (found) return found;
  }
  return null;
}

function mapElement(node: ElementNode, id: string, fn: (node: ElementNode) => ElementNode): ElementNode {
  if (node.id === id) return fn(node);
  if (!node.children?.length) return node;
  return { ...node, children: node.children.map((child) => mapElement(child, id, fn)) };
}

export function updateDocumentElement(
  doc: PopupDocument,
  id: string,
  fn: (node: ElementNode) => ElementNode,
): PopupDocument {
  return {
    ...doc,
    shell: mapElement(doc.shell, id, fn),
    steps: doc.steps.map((step) => ({
      ...step,
      content: mapElement(step.content, id, fn),
    })),
  };
}

export function setElementContent(doc: PopupDocument, id: string, content: string): PopupDocument {
  return updateDocumentElement(doc, id, (node) => {
    const key = textPropKey(node.type);
    if (!key) return node;
    return { ...node, props: { ...node.props, [key]: content } };
  });
}

export type ParentLoc = { parent: ElementNode; index: number };

export function findParent(node: ElementNode, id: string): ParentLoc | null {
  const kids = node.children ?? [];
  const index = kids.findIndex((child) => child.id === id);
  if (index >= 0) return { parent: node, index };
  for (const child of kids) {
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

export function findParentInDocument(doc: PopupDocument, id: string): ParentLoc | null {
  const inShell = findParent(doc.shell, id);
  if (inShell) return inShell;
  for (const step of doc.steps) {
    const found = findParent(step.content, id);
    if (found) return found;
  }
  return null;
}

/** Drop `id` among its siblings at `toIndex` in the list with `id` already removed. */
export function moveAmongSiblings(doc: PopupDocument, id: string, toIndex: number): PopupDocument {
  const loc = findParentInDocument(doc, id);
  if (!loc?.parent.children) return doc;
  const item = loc.parent.children[loc.index];
  const without = loc.parent.children.filter((child) => child.id !== id);
  const clamped = Math.max(0, Math.min(toIndex, without.length));
  const next = [...without.slice(0, clamped), item, ...without.slice(clamped)];
  if (next.every((child, index) => child.id === loc.parent.children![index]?.id)) return doc;
  return updateDocumentElement(doc, loc.parent.id, (node) => ({ ...node, children: next }));
}

export type AxisBox = { id: string; start: number; size: number };

/** Index in `items` (dragged sibling already omitted) to insert at. */
export function insertionIndexAlongAxis(items: AxisBox[], pointer: number): number {
  for (let i = 0; i < items.length; i++) {
    if (pointer < items[i].start + items[i].size / 2) return i;
  }
  return items.length;
}

export type ZoomMode = "fit" | "50" | "100" | "150";

export const ZOOM_MODES: readonly ZoomMode[] = ["fit", "50", "100", "150"];

export function zoomLabel(zoom: ZoomMode): string {
  return zoom === "fit" ? "Fit" : `${zoom}%`;
}

/** The −/+ buttons walk the discrete scale; "fit" sits below 50%. */
export function zoomStep(zoom: ZoomMode, direction: -1 | 1): ZoomMode {
  const index = ZOOM_MODES.indexOf(zoom);
  const next = Math.min(ZOOM_MODES.length - 1, Math.max(0, index + direction));
  return ZOOM_MODES[next];
}

export function zoomFactor(zoom: ZoomMode, fitScale: number): number {
  if (zoom === "50") return 0.5;
  if (zoom === "150") return 1.5;
  if (zoom === "fit") return Math.max(0.2, Math.min(fitScale, 1));
  return 1;
}

export function allIds(doc: PopupDocument): string[] {
  const ids: string[] = [];
  const walk = (node: ElementNode) => {
    ids.push(node.id);
    for (const child of node.children ?? []) walk(child);
  };
  walk(doc.shell);
  for (const step of doc.steps) walk(step.content);
  return ids;
}

export function makeIdFactory(doc: PopupDocument): () => string {
  const used = new Set(allIds(doc));
  return () => {
    let id = "";
    do {
      id = `el_${Math.random().toString(36).slice(2, 10)}`;
    } while (used.has(id));
    used.add(id);
    return id;
  };
}

export function cloneWithNewIds(node: ElementNode, nextId: () => string): ElementNode {
  return {
    ...node,
    id: nextId(),
    children: node.children?.map((child) => cloneWithNewIds(child, nextId)),
  };
}

export function isProtectedLayer(node: ElementNode | null): boolean {
  return !node || node.id === "shell" || node.type === "placeholder";
}

export function replaceNode(doc: PopupDocument, id: string, next: ElementNode): PopupDocument {
  if (doc.shell.id === id) return { ...doc, shell: next };
  const stepHit = doc.steps.some((step) => step.content.id === id);
  if (stepHit) {
    return {
      ...doc,
      steps: doc.steps.map((step) => (step.content.id === id ? { ...step, content: next } : step)),
    };
  }
  const loc = findParentInDocument(doc, id);
  if (!loc?.parent.children) return doc;
  const kids = loc.parent.children.slice();
  kids[loc.index] = next;
  return updateDocumentElement(doc, loc.parent.id, (node) => ({ ...node, children: kids }));
}

export function removeElement(doc: PopupDocument, id: string): PopupDocument {
  const node = findInDocument(doc, id);
  if (isProtectedLayer(node)) return doc;
  if (doc.steps.some((step) => step.content.id === id)) return doc;
  const loc = findParentInDocument(doc, id);
  if (!loc?.parent.children) return doc;
  const kids = loc.parent.children.filter((child) => child.id !== id);
  return updateDocumentElement(doc, loc.parent.id, (item) => ({ ...item, children: kids }));
}

export function insertChild(
  doc: PopupDocument,
  parentId: string,
  child: ElementNode,
  index?: number,
): PopupDocument {
  const parent = findInDocument(doc, parentId);
  if (!parent || parent.type === "placeholder") return doc;
  const kids = parent.children ? parent.children.slice() : [];
  const at = index == null ? kids.length : Math.max(0, Math.min(index, kids.length));
  kids.splice(at, 0, child);
  return updateDocumentElement(doc, parentId, (node) => ({ ...node, children: kids }));
}

export function isDescendant(doc: PopupDocument, ancestorId: string, id: string): boolean {
  const ancestor = findInDocument(doc, ancestorId);
  if (!ancestor || ancestorId === id) return false;
  return Boolean(findElement(ancestor, id));
}

export function moveTo(
  doc: PopupDocument,
  id: string,
  parentId: string,
  index: number,
): PopupDocument {
  if (id === parentId || isDescendant(doc, id, parentId)) return doc;
  const node = findInDocument(doc, id);
  if (!node || isProtectedLayer(node) || doc.steps.some((step) => step.content.id === id)) return doc;
  const stripped = removeElement(doc, id);
  const parent = findInDocument(stripped, parentId);
  if (!parent) return doc;
  const from = findParentInDocument(doc, id);
  let at = index;
  if (from?.parent.id === parentId && from.index < index) at = Math.max(0, index - 1);
  return insertChild(stripped, parentId, node, at);
}

export function duplicateElement(doc: PopupDocument, id: string, nextId: () => string): PopupDocument {
  const node = findInDocument(doc, id);
  if (!node || node.id === "shell") return doc;
  const clone = cloneWithNewIds(node, nextId);
  const loc = findParentInDocument(doc, id);
  if (loc) return insertChild(doc, loc.parent.id, clone, loc.index + 1);
  return doc;
}

export function wrapInContainer(doc: PopupDocument, id: string, nextId: () => string): PopupDocument {
  const node = findInDocument(doc, id);
  if (!node || node.id === "shell") return doc;
  const wrap: ElementNode = {
    id: nextId(),
    type: "container",
    name: "box",
    props: {},
    style: {},
    children: [node],
  };
  return replaceNode(doc, id, wrap);
}

export function renameElement(doc: PopupDocument, id: string, name: string): PopupDocument {
  return updateDocumentElement(doc, id, (node) => ({ ...node, name }));
}

export function setElementStyle(
  doc: PopupDocument,
  id: string,
  style: ElementNode["style"],
): PopupDocument {
  return updateDocumentElement(doc, id, (node) => ({ ...node, style: { ...style } }));
}

export function toggleHidden(
  doc: PopupDocument,
  id: string,
  viewport: "mobile" | "desktop",
): PopupDocument {
  return updateDocumentElement(doc, id, (node) => {
    const visibility = node.visibility ?? { mobile: true, desktop: true };
    return {
      ...node,
      visibility: { ...visibility, [viewport]: visibility[viewport] === false },
    };
  });
}

export function moveSibling(doc: PopupDocument, id: string, direction: "up" | "down"): PopupDocument {
  const loc = findParentInDocument(doc, id);
  if (!loc) return doc;
  const toIndex = direction === "up" ? loc.index - 1 : loc.index;
  if (direction === "up" && loc.index === 0) return doc;
  if (direction === "down" && loc.index >= (loc.parent.children?.length ?? 0) - 1) return doc;
  return moveAmongSiblings(doc, id, toIndex);
}

export function defaultBox(id: string): ElementNode {
  return defaultElement("container", id);
}

export function defaultElement(type: ElementType, id: string): ElementNode {
  const node: ElementNode = { id, type, props: {}, style: {} };
  switch (type) {
    case "container":
      return { ...node, name: "box", children: [] };
    case "heading1":
      return { ...node, props: { content: "Heading", expressionsEnabled: false } };
    case "heading2":
      return { ...node, props: { content: "Heading", expressionsEnabled: false } };
    case "text":
    case "inline_text":
      return { ...node, props: { content: "Text", expressionsEnabled: false } };
    case "image":
      return { ...node, props: { assetId: "", alt: "Image" } };
    case "icon":
      return { ...node, props: { name: "star", size: 24 } };
    case "countdown":
      return { ...node, props: { endsAt: null, durationMinutes: 60, expiredText: "Ended" } };
    case "button":
    case "plain_button":
      return { ...node, props: { label: "Button", expressionsEnabled: false } };
    case "submit_button":
      return { ...node, props: { label: "Submit", submitsForm: "", expressionsEnabled: false } };
    case "form":
      return { ...node, props: { id }, children: [] };
    case "input_name":
      return { ...node, props: { field: "full", placeholder: "Name", required: true, errorEmpty: "Required" } };
    case "input_email":
      return {
        ...node,
        props: { placeholder: "Email", required: true, errorEmpty: "Required", errorInvalid: "Invalid" },
      };
    case "input_phone":
      return {
        ...node,
        props: {
          placeholder: "Phone",
          required: true,
          defaultCountry: "US",
          errorEmpty: "Required",
          errorInvalid: "Invalid",
        },
      };
    case "input_birthday":
      return { ...node, props: { format: "MM/DD", required: false } };
    case "checkbox":
      return { ...node, props: { label: "Checkbox", required: false, defaultChecked: false, propertyKey: "opt_in" } };
    case "consent_block":
      return { ...node, props: { channel: "email", requireExplicitCheckbox: true } };
    case "choice_group":
      return { ...node, props: { questionKey: "q1", questionText: "Question", multiSelect: false }, children: [] };
    case "choice":
      return { ...node, props: { label: "Choice", value: "choice" } };
    case "game":
      return { ...node, props: { gameId: "spin_wheel", config: {} } };
    default:
      return node;
  }
}

export const INSERT_GROUPS: Array<{ group: string; items: Array<{ type: ElementType; label: string }> }> = [
  { group: "Layout", items: [{ type: "container", label: "Box" }] },
  {
    group: "Content",
    items: [
      { type: "heading1", label: "Heading 1" },
      { type: "heading2", label: "Heading 2" },
      { type: "text", label: "Text" },
      { type: "inline_text", label: "Inline text" },
      { type: "image", label: "Image" },
      { type: "icon", label: "Icon" },
      { type: "countdown", label: "Countdown" },
    ],
  },
  {
    group: "Buttons",
    items: [
      { type: "button", label: "Button" },
      { type: "submit_button", label: "Submit button" },
      { type: "plain_button", label: "Plain button" },
    ],
  },
  {
    group: "Form",
    items: [
      { type: "form", label: "Form" },
      { type: "input_name", label: "Name input" },
      { type: "input_email", label: "Email input" },
      { type: "input_phone", label: "Phone input" },
      { type: "input_birthday", label: "Birthday input" },
      { type: "checkbox", label: "Checkbox" },
      { type: "consent_block", label: "Consent block" },
      { type: "choice_group", label: "Choice group" },
      { type: "choice", label: "Choice" },
    ],
  },
  { group: "Games", items: [{ type: "game", label: "Game" }] },
];

export const INSERT_SHORTCUTS: Record<string, ElementType> = {
  c: "container",
  "1": "heading1",
  "2": "heading2",
  t: "text",
  i: "image",
  b: "button",
  s: "submit_button",
  f: "form",
  n: "input_name",
  e: "input_email",
  p: "input_phone",
  g: "game",
};

/** The single key that inserts this type, shown next to its name so merchants learn it. */
export function insertShortcut(type: ElementType): string {
  const key = Object.keys(INSERT_SHORTCUTS).find((item) => INSERT_SHORTCUTS[item] === type);
  return key ? key.toUpperCase() : "";
}

/** One name per element type, so the toolbar and the picker can never disagree. */
export function insertLabel(type: ElementType): string {
  for (const group of INSERT_GROUPS) {
    const item = group.items.find((entry) => entry.type === type);
    if (item) return item.label;
  }
  return type.replaceAll("_", " ");
}

export function insertElement(
  doc: PopupDocument,
  parentId: string,
  type: ElementType,
  nextId: () => string,
): PopupDocument {
  const inserted = insertChild(doc, parentId, defaultElement(type, nextId()));
  if (type !== "input_phone") return inserted;
  return insertChild(inserted, parentId, {
    ...defaultElement("consent_block", nextId()),
    props: { channel: "sms", requireExplicitCheckbox: true },
  });
}
