import type { PopupDocument } from "@email-popup/schema";

export type EditorPersistIntent = "autosave" | "restore" | "publish";

export function editorPersistPlan(intent: EditorPersistIntent): {
  writeRevision: boolean;
  writeLive: boolean;
  bustCache: boolean;
} {
  if (intent === "publish") {
    return { writeRevision: true, writeLive: true, bustCache: true };
  }
  return { writeRevision: true, writeLive: false, bustCache: false };
}

/** The editor works on the latest revision. Visitors only see `live` until Publish. */
export function editorWorkingDocument(
  live: PopupDocument,
  latestRevision: PopupDocument | null,
): PopupDocument {
  return latestRevision ?? live;
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** One-line caption for the version history list (SPEC 9.8). */
export function describeDocumentChange(before: PopupDocument, after: PopupDocument): string {
  const parts: string[] = [];
  if (before.name !== after.name) parts.push("name");
  if (!same(before.theme.colors, after.theme.colors)) parts.push("colors");
  if (!same(before.theme.fonts, after.theme.fonts)) parts.push("fonts");
  if (before.theme.radius.base !== after.theme.radius.base) parts.push("radius");
  if (
    !same(
      {
        text: before.theme.textStyles,
        button: before.theme.buttonStyles,
        input: before.theme.inputStyles,
        card: before.theme.cardStyles,
      },
      {
        text: after.theme.textStyles,
        button: after.theme.buttonStyles,
        input: after.theme.inputStyles,
        card: after.theme.cardStyles,
      },
    )
  ) {
    parts.push("styles");
  }
  if (before.steps.length < after.steps.length) parts.push("added-step");
  else if (before.steps.length > after.steps.length) parts.push("removed-step");
  else if (before.steps.map((step) => step.id).join() !== after.steps.map((step) => step.id).join()) {
    parts.push("step-order");
  } else if (before.steps.some((step, index) => step.name !== after.steps[index]?.name)) {
    parts.push("step-name");
  }
  if (!same(before.shell, after.shell) || !same(
    before.steps.map((step) => step.content),
    after.steps.map((step) => step.content),
  )) {
    parts.push("copy");
  }
  if (!same(before.settings, after.settings)) parts.push("settings");

  if (parts.length === 0) return "Saved";
  if (parts.length === 1) {
    const [only] = parts;
    if (only === "name") return "Renamed popup";
    if (only === "added-step") return "Added a step";
    if (only === "removed-step") return "Removed a step";
    if (only === "step-order") return "Reordered steps";
    if (only === "step-name") return "Renamed a step";
    if (only === "copy") return "Edited copy";
    return `Updated ${only}`;
  }
  const readable = parts.slice(0, 2).map((part) => {
    if (part === "added-step" || part === "removed-step" || part === "step-order" || part === "step-name") {
      return "steps";
    }
    if (part === "name") return "name";
    return part;
  });
  return `Updated ${readable[0]} and ${readable[1]}`;
}

export function revisionCaption(label: string | null | undefined): string {
  if (!label) return "Saved";
  if (label === "Restore") return "Restored a version";
  if (label === "Publish") return "Published";
  return label;
}
