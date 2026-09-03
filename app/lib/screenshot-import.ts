import type { ElementNode, PopupDocument, ThemeTokens } from "@email-popup/schema";
import { ELEMENT_TYPES, validateElementNode } from "@email-popup/schema";
import { cloneWithNewIds, makeIdFactory } from "./editor-tree.ts";
import { makeStepId } from "./editor-steps.ts";

export const IMPORT_MAX_BYTES = 8 * 1024 * 1024;
export const IMPORT_DAILY_LIMIT = 20;
export const IMPORT_MAX_DEPTH = 6;
export const IMPORT_MAX_NODES = 40;

export const IMPORT_BANNER = "Generated from your image — review before publishing";
export const IMPORT_STARTING_POINT =
  "This is a starting point. Structure, layout, text, colours, button shapes, and rough spacing usually come through. Exact fonts, fine spacing, and images need a look — a screenshot is flattened, so photos arrive as cropped bitmaps and you should re-upload the real asset.";

export type ImportHints = {
  palette?: string[];
  notes?: string;
};

export function colourOfferCopy(count: number): string {
  return `We found ${count} colours in this image. Add them to your theme?`;
}

export function remainingQuota(usedToday: number, limit = IMPORT_DAILY_LIMIT): number {
  return Math.max(0, limit - Math.max(0, usedToday));
}

export function allowedImportType(mime: string, name: string): "png" | "jpg" | null {
  const lower = name.toLowerCase();
  if (mime === "image/png" || lower.endsWith(".png")) return "png";
  if (mime === "image/jpeg" || mime === "image/jpg" || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return "jpg";
  }
  return null;
}

export function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed) as unknown;
}

export function countNodes(node: ElementNode): number {
  return 1 + (node.children ?? []).reduce((sum, child) => sum + countNodes(child), 0);
}

export function treeDepth(node: ElementNode, depth = 1): number {
  if (!node.children?.length) return depth;
  return Math.max(...node.children.map((child) => treeDepth(child, depth + 1)));
}

export function generatedTreeErrors(node: ElementNode): string[] {
  const errors: string[] = [];
  if (treeDepth(node) > IMPORT_MAX_DEPTH) errors.push(`Tree depth must be at most ${IMPORT_MAX_DEPTH}`);
  if (countNodes(node) > IMPORT_MAX_NODES) errors.push(`Tree must have at most ${IMPORT_MAX_NODES} nodes`);
  return errors;
}

export function checkGeneratedContent(input: unknown): { ok: true; node: ElementNode } | { ok: false; errors: string[] } {
  const parsed = validateElementNode(input);
  if (!parsed.ok) return parsed;
  const extra = generatedTreeErrors(parsed.node);
  if (extra.length) return { ok: false, errors: extra };
  return parsed;
}

export function visionSystemPrompt(theme: ThemeTokens, hints?: ImportHints): string {
  const tokens = Object.keys(theme.colors).join(", ");
  const palette = hints?.palette?.length ? `Suggested palette from the image: ${hints.palette.join(", ")}.` : "";
  const notes = hints?.notes ? `Structured hints: ${hints.notes}` : "";
  return [
    "Return only JSON matching ElementNode. No commentary.",
    `Use only these element types: ${ELEMENT_TYPES.join(", ")}.`,
    `Reference theme colour tokens by name (${tokens}). Never emit raw hex except in customCss.`,
    "Prefer container with flex layout over absolute positioning.",
    "Every image must have non-empty alt.",
    "Any capture field must be the correct typed input element (input_email, input_phone, input_name, input_birthday), never a generic text input.",
    `Maximum tree depth ${IMPORT_MAX_DEPTH}, maximum ${IMPORT_MAX_NODES} nodes.`,
    "Output must parse as JSON with no commentary.",
    palette,
    notes,
  ]
    .filter(Boolean)
    .join("\n");
}

export function insertGeneratedStep(
  doc: PopupDocument,
  content: ElementNode,
  source: { hash: string; path: string },
): PopupDocument {
  const nextId = makeIdFactory(doc);
  const step = {
    id: makeStepId(doc, "custom"),
    type: "custom" as const,
    name: "From image",
    content: cloneWithNewIds(content, nextId),
    generatedFromImage: { hash: source.hash, path: source.path },
  };
  return { ...doc, steps: [...doc.steps, step] };
}

export function replaceGeneratedStep(
  doc: PopupDocument,
  stepId: string,
  content: ElementNode,
  source: { hash: string; path: string },
): PopupDocument {
  const nextId = makeIdFactory(doc);
  return {
    ...doc,
    steps: doc.steps.map((step) =>
      step.id === stepId
        ? {
            ...step,
            content: cloneWithNewIds(content, nextId),
            generatedFromImage: { hash: source.hash, path: source.path },
          }
        : step,
    ),
  };
}

export function addImportedThemeColours(doc: PopupDocument, hexes: string[]): PopupDocument {
  const colors = { ...doc.theme.colors };
  let n = 1;
  for (const hex of hexes) {
    const value = hex.startsWith("#") ? hex : `#${hex}`;
    if (Object.values(colors).some((existing) => existing.toLowerCase() === value.toLowerCase())) continue;
    while (colors[`import_${n}`]) n += 1;
    colors[`import_${n}`] = value;
    n += 1;
  }
  return { ...doc, theme: { ...doc.theme, colors } };
}

/** Bucket opaque pixels into up to `max` hex colours. */
export function extractPalette(pixels: Uint8ClampedArray, max = 5): string[] {
  const buckets = new Map<string, number>();
  for (let i = 0; i + 3 < pixels.length; i += 16) {
    const a = pixels[i + 3] ?? 0;
    if (a < 200) continue;
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    if (r + g + b > 750 || r + g + b < 40) continue;
    const key = `${Math.round(r / 24) * 24},${Math.round(g / 24) * 24},${Math.round(b / 24) * 24}`;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([key]) => {
      const [r, g, b] = key.split(",").map(Number);
      return `#${[r, g, b].map((n) => Math.max(0, Math.min(255, n ?? 0)).toString(16).padStart(2, "0")).join("")}`;
    });
}
