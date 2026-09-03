import { isGameId } from "@email-popup/games";
import type { ElementNode, PopupDocument } from "@email-popup/schema";

/** First game in step order. Reports join this, they do not parse documents (SPEC 15.4). */
export function primaryGameIdFromDocument(document: PopupDocument): string | null {
  for (const step of document.steps) {
    const found = firstGameId(step.content);
    if (found) return found;
  }
  return firstGameId(document.shell);
}

function firstGameId(node: ElementNode | undefined): string | null {
  if (!node) return null;
  if (node.type === "game") {
    const id = String(node.props.gameId || "");
    return isGameId(id) ? id : null;
  }
  for (const child of node.children || []) {
    const found = firstGameId(child);
    if (found) return found;
  }
  return null;
}
