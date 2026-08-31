import type { ElementNode, PopupDocument, Step, StepType } from "@email-popup/schema";
import { cloneWithNewIds, defaultElement, makeIdFactory } from "./editor-tree.ts";

export const STEP_TYPES: Array<{ type: StepType; label: string }> = [
  { type: "floating_button", label: "Floating button" },
  { type: "game", label: "Game" },
  { type: "question", label: "Question" },
  { type: "capture_email", label: "Email" },
  { type: "capture_phone", label: "Phone" },
  { type: "reward", label: "Reward" },
  { type: "message", label: "Message" },
  { type: "custom", label: "Custom" },
];

const SLUG: Record<StepType, string> = {
  floating_button: "fab",
  game: "game",
  question: "question",
  capture_email: "capture",
  capture_phone: "phone",
  reward: "reward",
  message: "message",
  custom: "custom",
};

export function stepTypeLabel(type: StepType): string {
  return STEP_TYPES.find((item) => item.type === type)?.label ?? type;
}

export function makeStepId(doc: PopupDocument, type: StepType): string {
  const used = new Set(doc.steps.map((step) => step.id));
  const base = `s_${SLUG[type]}`;
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}_${n}`)) n += 1;
  return `${base}_${n}`;
}

export function defaultStepContent(type: StepType, nextId: () => string): ElementNode {
  switch (type) {
    case "game":
      return defaultElement("game", nextId());
    case "question":
      return {
        ...defaultElement("choice_group", nextId()),
        children: [
          { ...defaultElement("choice", nextId()), props: { label: "Yes", value: "yes" } },
          { ...defaultElement("choice", nextId()), props: { label: "No", value: "no" } },
        ],
      };
    case "capture_email":
      return defaultElement("input_email", nextId());
    case "capture_phone":
      return {
        ...defaultElement("container", nextId()),
        children: [
          defaultElement("input_phone", nextId()),
          {
            ...defaultElement("consent_block", nextId()),
            props: { channel: "sms", requireExplicitCheckbox: true },
          },
        ],
      };
    case "floating_button":
      return defaultElement("button", nextId());
    case "reward":
      return { ...defaultElement("text", nextId()), props: { content: "Your reward", expressionsEnabled: false } };
    case "message":
      return { ...defaultElement("text", nextId()), props: { content: "Thanks", expressionsEnabled: false } };
    default:
      return { ...defaultElement("container", nextId()), children: [] };
  }
}

export function addStep(doc: PopupDocument, type: StepType): PopupDocument {
  const nextId = makeIdFactory(doc);
  const step: Step = {
    id: makeStepId(doc, type),
    type,
    name: stepTypeLabel(type),
    content: defaultStepContent(type, nextId),
  };
  return { ...doc, steps: [...doc.steps, step] };
}

export function renameStep(doc: PopupDocument, id: string, name: string): PopupDocument {
  const trimmed = name.trim();
  if (!trimmed) return doc;
  return {
    ...doc,
    steps: doc.steps.map((step) => (step.id === id ? { ...step, name: trimmed } : step)),
  };
}

export function duplicateStep(doc: PopupDocument, id: string): PopupDocument {
  const index = doc.steps.findIndex((step) => step.id === id);
  if (index < 0) return doc;
  const source = doc.steps[index];
  const nextId = makeIdFactory(doc);
  const copy: Step = {
    ...source,
    id: makeStepId(doc, source.type),
    content: cloneWithNewIds(source.content, nextId),
  };
  const steps = doc.steps.slice();
  steps.splice(index + 1, 0, copy);
  return { ...doc, steps };
}

export function deleteStep(doc: PopupDocument, id: string): PopupDocument {
  if (doc.steps.length <= 1) return doc;
  if (!doc.steps.some((step) => step.id === id)) return doc;
  return { ...doc, steps: doc.steps.filter((step) => step.id !== id) };
}

/** Drop `id` at `toIndex` in the list with `id` already removed. Ids travel; names are not rewritten. */
export function moveStep(doc: PopupDocument, id: string, toIndex: number): PopupDocument {
  const from = doc.steps.findIndex((step) => step.id === id);
  if (from < 0) return doc;
  const item = doc.steps[from];
  const without = doc.steps.filter((step) => step.id !== id);
  const clamped = Math.max(0, Math.min(toIndex, without.length));
  const steps = [...without.slice(0, clamped), item, ...without.slice(clamped)];
  if (steps.every((step, index) => step.id === doc.steps[index]?.id)) return doc;
  return { ...doc, steps };
}

export function moveStepBy(doc: PopupDocument, id: string, direction: "left" | "right"): PopupDocument {
  const from = doc.steps.findIndex((step) => step.id === id);
  if (from < 0) return doc;
  if (direction === "left") {
    if (from === 0) return doc;
    return moveStep(doc, id, from - 1);
  }
  if (from >= doc.steps.length - 1) return doc;
  return moveStep(doc, id, from + 1);
}
