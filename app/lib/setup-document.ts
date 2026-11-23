import { editorGame, mergeGameConfig, parseOutcomeRows } from "@email-popup/games";
import { isGameId, type GameId } from "@email-popup/games/ids";
import {
  validatePopupDocument,
  type ElementNode,
  type PopupDocument,
  type Step,
} from "@email-popup/schema";
import { documentAssetIds } from "./editor-properties.ts";
import { skeletonDocument } from "./skeletons.ts";
import type { Trigger } from "./triggers.ts";

export const SETUP_STEPS = [
  "template",
  "theme",
  "logo",
  "button",
  "first",
  "collection",
  "reward",
  "triggers",
  "publish",
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type SetupLibraryImage = {
  url: string;
  label: string;
};

export const SETUP_STEP_LABELS: Record<SetupStep, string> = {
  template: "Template",
  theme: "Theme",
  logo: "Logo",
  button: "Floating button",
  first: "First step",
  collection: "Collection",
  reward: "Reward",
  triggers: "Triggers",
  publish: "Publish",
};

export const SETUP_QUICK_TRIGGERS = ["time_delay", "exit_intent", "scroll_depth"] as const;

export type SetupFirstStep =
  | { kind: "quiz" }
  | { kind: "game"; gameId: GameId }
  | { kind: "email" };

export type SetupQuizAnswer = { id: string; label: string };

export type SetupQuizDraft = {
  questionText: string;
  answers: SetupQuizAnswer[];
};

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

export function parseSetupStep(step: string | null, brandDone = false): SetupStep | null {
  if (brandDone) return "publish";
  if (!step) return null;
  return (SETUP_STEPS as readonly string[]).includes(step) ? (step as SetupStep) : null;
}

export function resolveSetupStep(input: {
  hasCampaign: boolean;
  step: string | null;
  brandDone?: boolean;
}): SetupStep {
  if (!input.hasCampaign) return "template";
  const parsed = parseSetupStep(input.step, Boolean(input.brandDone));
  if (!parsed || parsed === "template") return "theme";
  return parsed;
}

export function nextSetupStep(step: SetupStep): SetupStep | null {
  const index = SETUP_STEPS.indexOf(step);
  return SETUP_STEPS[index + 1] ?? null;
}

export function previousSetupStep(step: SetupStep): SetupStep | null {
  const index = SETUP_STEPS.indexOf(step);
  if (index <= 1) return null;
  return SETUP_STEPS[index - 1] ?? null;
}

export function parsePopupDocumentJson(raw: string, fallback: PopupDocument): PopupDocument {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const checked = validatePopupDocument(parsed);
    return checked.ok ? checked.document : fallback;
  } catch {
    return fallback;
  }
}

export function patchFloatingButton(
  doc: PopupDocument,
  input: { enabled: boolean; position?: PopupDocument["settings"]["floatingButton"]["position"]; label?: string },
): PopupDocument {
  const current = doc.settings.floatingButton;
  return {
    ...doc,
    settings: {
      ...doc.settings,
      floatingButton: {
        enabled: input.enabled,
        label: (input.label ?? current.label).trim() || "Open",
        position: input.position ?? current.position,
      },
    },
  };
}

export function allowedLogoType(mime: string, name: string): boolean {
  const lower = name.toLowerCase();
  if (mime === "image/png" || lower.endsWith(".png")) return true;
  if (mime === "image/jpeg" || mime === "image/jpg" || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return true;
  }
  if (mime === "image/webp" || lower.endsWith(".webp")) return true;
  if (mime === "image/gif" || lower.endsWith(".gif")) return true;
  return false;
}

export function libraryImageLabel(url: string): string {
  if (url.startsWith("data:")) return "Uploaded image";
  try {
    const path = new URL(url).pathname.split("/").filter(Boolean).pop() || url;
    return decodeURIComponent(path);
  } catch {
    return url.slice(0, 48);
  }
}

export function collectLibraryImages(urls: string[]): SetupLibraryImage[] {
  const seen = new Set<string>();
  const out: SetupLibraryImage[] = [];
  for (const raw of urls) {
    const url = raw.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, label: libraryImageLabel(url) });
  }
  return out.slice(0, 40);
}

export function libraryImagesFromDocuments(documents: PopupDocument[], extra: string[] = []): SetupLibraryImage[] {
  const urls = [...extra];
  for (const doc of documents) urls.push(...documentAssetIds(doc));
  return collectLibraryImages(urls);
}

export function filterLibraryImages(items: SetupLibraryImage[], query: string): SetupLibraryImage[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;
  return items.filter((item) => item.label.toLowerCase().includes(needle));
}

export function sameSetupFirstStep(a: SetupFirstStep, b: SetupFirstStep): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "game" && b.kind === "game") return a.gameId === b.gameId;
  return true;
}

function gameNodeFromStep(step: Step | undefined): ElementNode | null {
  if (!step) return null;
  const walk = (node: ElementNode): ElementNode | null => {
    if (node.type === "game") return node;
    for (const child of node.children ?? []) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  return walk(step.content);
}

function cloneTree(node: ElementNode): ElementNode {
  return JSON.parse(JSON.stringify(node)) as ElementNode;
}

function isPhotoNode(node: ElementNode): boolean {
  return node.type === "image" && node.name === "Photo";
}

function isLayoutShell(node: ElementNode): boolean {
  return node.type === "container" && /_(split|stage|col)$/.test(node.id);
}

function unwrapPayload(node: ElementNode): ElementNode {
  if (!isLayoutShell(node)) return node;
  const inner = (node.children ?? []).find((child) => !isPhotoNode(child));
  return inner ? unwrapPayload(inner) : node;
}

function withPayload(shell: ElementNode, payload: ElementNode): ElementNode {
  if (!isLayoutShell(shell)) return payload;
  const children = shell.children ?? [];
  if (children.some(isPhotoNode)) {
    return {
      ...shell,
      children: children.map((child) => (isPhotoNode(child) ? child : withPayload(child, payload))),
    };
  }
  return { ...shell, children: [payload] };
}

function rekeyTree(node: ElementNode, suffix: string): ElementNode {
  return {
    ...node,
    id: `${node.id}${suffix}`,
    children: node.children?.map((child) => rekeyTree(child, suffix)),
  };
}

function nestInVisibleShell(doc: PopupDocument, opener: Step): Step {
  const payload = unwrapPayload(opener.content);
  const donor = doc.steps.find((step) => isLayoutShell(step.content));
  if (!donor) return { ...opener, content: payload };
  const donorStays = donor.type !== "game" && donor.type !== "question";
  const shell = donorStays ? rekeyTree(cloneTree(donor.content), `_${opener.id}`) : donor.content;
  return { ...opener, content: withPayload(shell, payload) };
}

function stepsAfterOpener(doc: PopupDocument): Step[] {
  const rest = doc.steps.filter((step) => step.type !== "game" && step.type !== "question");
  return rest.length > 0 ? rest : [];
}

function gameIdFromStep(step: Step | undefined): GameId | null {
  if (!step || step.type !== "game") return null;
  const raw = String(gameNodeFromStep(step)?.props.gameId || "");
  return isGameId(raw) ? raw : null;
}

function cloneDefaultGameConfig(gameId: GameId): Record<string, unknown> {
  const raw = editorGame(gameId)?.defaultConfig;
  if (!raw || typeof raw !== "object") return {};
  return JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
}

function configIsEmpty(config: unknown): boolean {
  return !config || typeof config !== "object" || Object.keys(config as object).length === 0;
}

function patchStepGameId(step: Step, gameId: GameId): Step {
  const patchNode = (node: ElementNode): ElementNode => {
    if (node.type === "game") {
      const same = String(node.props.gameId || "") === gameId;
      const keep = same && !configIsEmpty(node.props.config) ? node.props.config : cloneDefaultGameConfig(gameId);
      return { ...node, props: { ...node.props, gameId, config: keep } };
    }
    return {
      ...node,
      children: node.children?.map(patchNode),
    };
  };
  return {
    ...step,
    name: editorGame(gameId)?.meta.name || step.name,
    content: patchNode(step.content),
  };
}

export function readSetupFirstStep(doc: PopupDocument): SetupFirstStep {
  const first = doc.steps[0];
  const gameId = gameIdFromStep(first);
  if (gameId) return { kind: "game", gameId };
  if (first?.type === "question") return { kind: "quiz" };
  return { kind: "email" };
}

export function applySetupFirstStep(doc: PopupDocument, choice: SetupFirstStep): PopupDocument {
  const current = readSetupFirstStep(doc);
  if (sameSetupFirstStep(current, choice) && choice.kind !== "game") return doc;
  if (choice.kind === "email") {
    const rest = doc.steps.filter((step) => step.type !== "game" && step.type !== "question");
    return { ...doc, steps: rest.length > 0 ? rest : doc.steps };
  }
  if (choice.kind === "game") {
    const existing = doc.steps.find((step) => step.type === "game");
    const siblingHasShell = doc.steps.some(
      (step) => step.id !== existing?.id && isLayoutShell(step.content),
    );
    if (existing && (isLayoutShell(existing.content) || !siblingHasShell)) {
      return {
        ...doc,
        steps: doc.steps.map((step) => (step.id === existing.id ? patchStepGameId(step, choice.gameId) : step)),
      };
    }
    if (existing) {
      const patched = patchStepGameId(existing, choice.gameId);
      const donor = doc.steps.find((step) => step.id !== existing.id && isLayoutShell(step.content));
      const content = donor
        ? withPayload(rekeyTree(cloneTree(donor.content), `_${patched.id}`), unwrapPayload(patched.content))
        : patched.content;
      return {
        ...doc,
        steps: doc.steps.map((step) => (step.id === existing.id ? { ...patched, content } : step)),
      };
    }
    const template = skeletonDocument("game_email", doc.id, doc.name).steps.find((step) => step.type === "game");
    if (!template) return doc;
    const opener = nestInVisibleShell(doc, patchStepGameId(template, choice.gameId));
    return { ...doc, steps: [opener, ...stepsAfterOpener(doc)] };
  }
  const existing = doc.steps.find((step) => step.type === "question");
  const question =
    existing ??
    skeletonDocument("quiz_email", doc.id, doc.name).steps.find((step) => step.type === "question");
  if (!question) return doc;
  return { ...doc, steps: [nestInVisibleShell(doc, question), ...stepsAfterOpener(doc)] };
}

export type SetupGameOptions = {
  fieldKey: string;
  fieldLabel: string;
  minItems: number;
  maxItems: number;
  items: { key: string; label: string }[];
};

export function readSetupGameOptions(doc: PopupDocument): SetupGameOptions | null {
  const first = doc.steps[0];
  const gameId = gameIdFromStep(first);
  const node = gameNodeFromStep(first);
  if (!gameId || !node) return null;
  const game = editorGame(gameId);
  const field = game?.configSchema.find((item) => item.type === "outcome_list");
  if (!game || !field || field.type !== "outcome_list") return null;
  const config = mergeGameConfig(game.defaultConfig, node.props.config);
  const rows = parseOutcomeRows(config[field.key]);
  return {
    fieldKey: field.key,
    fieldLabel: field.label,
    minItems: field.minItems,
    maxItems: field.maxItems,
    items: rows.map((row) => ({ key: row.key, label: row.label })),
  };
}

export function patchSetupGameOptionLabels(
  doc: PopupDocument,
  items: { key: string; label: string }[],
): PopupDocument {
  const options = readSetupGameOptions(doc);
  const first = doc.steps[0];
  const gameId = gameIdFromStep(first);
  const node = gameNodeFromStep(first);
  if (!options || !gameId || !node) return doc;
  const game = editorGame(gameId);
  if (!game) return doc;
  const config = mergeGameConfig(game.defaultConfig, node.props.config);
  const current = parseOutcomeRows(config[options.fieldKey]);
  const nextRows = items
    .map((item, index) => {
      const label = item.label.trim();
      const prev = current.find((row) => row.key === item.key) ?? current[index];
      return {
        ...prev,
        key: item.key || prev?.key || `o_${index + 1}`,
        label,
        weight: prev?.weight ?? (index === 0 ? 100 : 0),
      };
    })
    .filter((row) => row.label);
  if (nextRows.length < options.minItems) return doc;
  const nextConfig = { ...config, [options.fieldKey]: nextRows };
  const patchNode = (currentNode: ElementNode): ElementNode => {
    if (currentNode.id === node.id && currentNode.type === "game") {
      return { ...currentNode, props: { ...currentNode.props, config: nextConfig } };
    }
    return { ...currentNode, children: currentNode.children?.map(patchNode) };
  };
  return {
    ...doc,
    steps: doc.steps.map((step, index) =>
      index === 0 ? { ...step, content: patchNode(step.content) } : step,
    ),
  };
}

function findChoiceGroup(node: ElementNode): ElementNode | null {
  if (node.type === "choice_group") return node;
  for (const child of node.children || []) {
    const found = findChoiceGroup(child);
    if (found) return found;
  }
  return null;
}

function mapNode(node: ElementNode, fn: (current: ElementNode) => ElementNode): ElementNode {
  const next = fn(node);
  return {
    ...next,
    children: next.children?.map((child) => mapNode(child, fn)),
  };
}

export function readQuizDraft(doc: PopupDocument): SetupQuizDraft | null {
  const question = doc.steps.find((step) => step.type === "question");
  if (!question) return null;
  const group = findChoiceGroup(question.content);
  if (!group) return null;
  const answers = (group.children || [])
    .filter((child) => child.type === "choice")
    .map((child) => ({
      id: child.id,
      label: String(child.props.label || ""),
    }));
  return {
    questionText: String(group.props.questionText || ""),
    answers,
  };
}

function slugValue(label: string, index: number): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return slug || `answer_${index + 1}`;
}

export function patchQuizDraft(doc: PopupDocument, draft: SetupQuizDraft): PopupDocument {
  const answers = draft.answers
    .map((answer) => ({ ...answer, label: answer.label.trim() }))
    .filter((answer) => answer.label);
  if (answers.length < 2) return doc;
  return {
    ...doc,
    steps: doc.steps.map((step) => {
      if (step.type !== "question") return step;
      return {
        ...step,
        content: mapNode(step.content, (node) => {
          if (node.type !== "choice_group") return node;
          return {
            ...node,
            props: {
              ...node.props,
              questionText: draft.questionText.trim() || String(node.props.questionText || ""),
            },
            children: answers.map((answer, index) => ({
              id: answer.id || `choice_${index + 1}`,
              type: "choice" as const,
              props: { label: answer.label, value: slugValue(answer.label, index) },
              style: {},
            })),
          };
        }),
      };
    }),
  };
}

export function applySetupCollection(doc: PopupDocument, collectSms: boolean): PopupDocument {
  const existingPhone = doc.steps.find((step) => step.type === "capture_phone");
  const withoutPhone = doc.steps.filter((step) => step.type !== "capture_phone");
  if (!collectSms) return { ...doc, steps: withoutPhone };
  const phone =
    existingPhone ||
    skeletonDocument("email_sms", doc.id, doc.name).steps.find((step) => step.type === "capture_phone");
  if (!phone) return doc;
  const emailIndex = withoutPhone.findIndex((step) => step.type === "capture_email");
  const rewardIndex = withoutPhone.findIndex((step) => step.type === "reward");
  const insertAt =
    emailIndex >= 0 ? emailIndex + 1 : rewardIndex >= 0 ? rewardIndex : withoutPhone.length;
  const next = [...withoutPhone];
  next.splice(insertAt, 0, phone);
  return { ...doc, steps: next };
}

export type DesktopPhotoSide = "left" | "right";

export type DesktopPhoto = {
  assetId: string;
  side: DesktopPhotoSide;
};

function containsPhoto(node: ElementNode): boolean {
  if (isPhotoNode(node)) return true;
  return (node.children ?? []).some(containsPhoto);
}

function desktopPhotoNode(id: string, assetId: string): ElementNode {
  return {
    id,
    type: "image",
    name: "Photo",
    props: { assetId, alt: "Photo" },
    visibility: { mobile: false, desktop: true },
    style: {
      size: { height: { value: 420, unit: "px" }, shrink: false },
      customCss: "flex:0 0 42%;object-fit:cover;display:block;align-self:stretch",
      responsive: {
        mobile: {
          size: { width: { value: 100, unit: "%" }, height: { value: 200, unit: "px" } },
          customCss: "flex:none;object-fit:cover;display:block;width:100%;height:200px",
        },
      },
    },
  };
}

function rowLayout(direction: "row" | "column"): NonNullable<ElementNode["style"]>["layout"] {
  return {
    direction,
    alignMain: direction === "column" ? "center" : "start",
    alignCross: direction === "column" ? "center" : "stretch",
    gap: { value: 12, unit: "px" },
    wrap: false,
    overflow: "visible",
  };
}

function moveDesktopPhoto(node: ElementNode, assetId: string, side: DesktopPhotoSide): ElementNode {
  if (!node.children) return node;
  const children = node.children.map((child) => moveDesktopPhoto(child, assetId, side));
  const index = children.findIndex(isPhotoNode);
  if (index < 0) return { ...node, children };
  const current = children[index];
  if (!current) return { ...node, children };
  const photo = { ...current, props: { ...current.props, assetId, alt: "Photo" } };
  const rest = children.filter((_, childIndex) => childIndex !== index);
  return { ...node, children: side === "left" ? [photo, ...rest] : [...rest, photo] };
}

function placeDesktopPhoto(
  node: ElementNode,
  assetId: string,
  side: DesktopPhotoSide,
  photoId: string,
): ElementNode {
  if (containsPhoto(node)) return moveDesktopPhoto(node, assetId, side);
  const photo = desktopPhotoNode(photoId, assetId);
  return {
    id: `${node.id}_split`,
    type: "container",
    props: {},
    style: {
      layout: rowLayout("row"),
      size: { width: { value: 100, unit: "%" }, minHeight: { value: 320, unit: "px" } },
      responsive: { mobile: { layout: rowLayout("column") } },
    },
    children: side === "left" ? [photo, node] : [node, photo],
  };
}

export function readDesktopPhoto(doc: PopupDocument): DesktopPhoto | null {
  const walk = (node: ElementNode): DesktopPhoto | null => {
    const children = node.children ?? [];
    const index = children.findIndex(isPhotoNode);
    if (index >= 0) {
      const assetId = String(children[index]?.props.assetId || "");
      if (!assetId) return null;
      return { assetId, side: index === 0 ? "left" : "right" };
    }
    for (const child of children) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  for (const step of doc.steps) {
    const found = walk(step.content);
    if (found) return found;
  }
  return null;
}

export function setDesktopPhoto(
  doc: PopupDocument,
  input: { assetId?: string; side?: DesktopPhotoSide },
): PopupDocument {
  const current = readDesktopPhoto(doc);
  const side = input.side ?? current?.side ?? "left";
  const assetId = (input.assetId ?? current?.assetId ?? "").trim();
  if (!assetId) return doc;
  return {
    ...doc,
    steps: doc.steps.map((step) => ({
      ...step,
      content: placeDesktopPhoto(step.content, assetId, side, `${doc.id}_${step.id}_photo`),
    })),
  };
}

export function triggerSummary(trigger: Trigger): string {
  switch (trigger.kind) {
    case "time_delay":
      return `After ${trigger.seconds} seconds`;
    case "scroll_depth":
      return `Scroll ${trigger.percent}%`;
    case "exit_intent":
      return "Exit intent";
    case "fast_scroll_up":
      return "Fast scroll up";
    case "idle":
      return `After ${trigger.seconds}s idle`;
    case "element_click":
      return trigger.selector ? `Click ${trigger.selector}` : "Element click";
    case "page_count":
      return `After ${trigger.pages} pages`;
    case "cart_value":
      return `Cart ${trigger.comparator} ${trigger.amount}`;
    case "add_to_cart":
      return "Add to cart";
    default:
      return trigger.eventName ? `Event ${trigger.eventName}` : "Custom event";
  }
}
