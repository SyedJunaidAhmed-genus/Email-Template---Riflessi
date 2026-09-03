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
