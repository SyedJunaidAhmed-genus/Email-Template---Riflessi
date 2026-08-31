import type { ElementNode, PopupDocument } from "@email-popup/schema";

const TEXT_TYPES = new Set([
  "heading1",
  "heading2",
  "text",
  "inline_text",
  "button",
  "submit_button",
  "plain_button",
]);

export type LayerRow = {
  id: string;
  type: string;
  name: string;
  depth: number;
  region: "shell" | "step";
};

export function isTextElement(type: string): boolean {
  return TEXT_TYPES.has(type);
}

export function elementLabel(node: ElementNode): string {
  return node.name || (typeof node.props.content === "string" && node.props.content) || node.type;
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
  return updateDocumentElement(doc, id, (node) => ({
    ...node,
    props: { ...node.props, content },
  }));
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
