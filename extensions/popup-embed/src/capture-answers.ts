/** Collect quiz answers for Klaviyo `ep_answer_<questionKey>` (SPEC 14.2). */

export function collectPopupAnswers(root: ParentNode): Record<string, string> {
  const answers: Record<string, string> = {};
  root.querySelectorAll("[data-question-key]").forEach((node) => {
    const el = node as HTMLInputElement;
    const tag = String(el.tagName || "").toLowerCase();
    if (tag !== "input" && tag !== "select" && tag !== "textarea") return;
    const key = el.getAttribute("data-question-key")?.trim();
    if (!key) return;
    const type = String(el.type || "").toLowerCase();
    if ((type === "radio" || type === "checkbox") && !el.checked) return;
    const value = String(el.value ?? "").trim();
    if (!value) return;
    answers[key] = answers[key] ? `${answers[key]},${value}` : value;
  });
  const game = root.querySelector("[data-ep-game]");
  const result = game?.getAttribute("data-ep-game-result")?.trim();
  if (result) answers.game_result = result;
  return answers;
}

export function collectGameId(root: ParentNode): string | null {
  const game = root.querySelector("[data-ep-game]");
  const id = game?.getAttribute("data-ep-game")?.trim();
  return id || null;
}
