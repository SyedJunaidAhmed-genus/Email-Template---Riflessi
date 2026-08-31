import type { ElementNode, PopupDocument } from "@email-popup/schema";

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
  return { id, type: "container", name: "box", props: {}, style: {}, children: [] };
}
