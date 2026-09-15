import type { PopupDocument, Step } from "@email-popup/schema";

export function contentSteps(doc: PopupDocument): PopupDocument["steps"] {
  return doc.steps.filter((step) => step.type !== "floating_button");
}

export function firstContentStepId(doc: PopupDocument): string {
  return contentSteps(doc)[0]?.id || doc.steps[0]?.id || "";
}

export function resolveGoto(
  doc: PopupDocument,
  currentId: string,
  target: string,
): string {
  const steps = contentSteps(doc);
  if (target !== "next" && target !== "previous") {
    return steps.some((step) => step.id === target) ? target : "";
  }
  const index = steps.findIndex((step) => step.id === currentId);
  if (index < 0) return "";
  return (target === "next" ? steps[index + 1] : steps[index - 1])?.id || "";
}

export function nextAfterCapture(doc: PopupDocument, currentId: string): string {
  const step = doc.steps.find((item) => item.id === currentId);
  const submitGoto = step?.onSubmit?.find((action) => action.kind === "goto_step");
  if (submitGoto && submitGoto.kind === "goto_step") {
    return resolveGoto(doc, currentId, String(submitGoto.stepId));
  }
  return resolveGoto(doc, currentId, "next");
}

export function shouldAdvanceOnAnswer(step: Step | undefined): boolean {
  if (!step || step.type !== "question") return false;
  if (step.content.type === "choice_group" && step.content.props.multiSelect === true) {
    return false;
  }
  return true;
}

export function stepTypesInOrder(doc: PopupDocument): Step["type"][] {
  return contentSteps(doc).map((step) => step.type);
}
