/** Collect quiz answers for Klaviyo `ep_answer_<questionKey>` (SPEC 14.2). */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function looksLikeEmail(value: string): boolean {
  return EMAIL.test(value);
}

export function validateCaptureFields(form: HTMLFormElement): string | null {
  const fields = form.querySelectorAll("input, textarea, select");
  for (const node of fields) {
    const el = node as HTMLInputElement;
    const type = String(el.type || "").toLowerCase();
    if (type === "hidden" || type === "submit" || type === "button" || type === "reset") continue;
    if (type === "checkbox" || type === "radio") continue;
    const value = String(el.value ?? "").trim();
    const required = el.required || el.hasAttribute("required");
    if (required && !value) {
      return el.getAttribute("data-ep-error-empty") || "This field is required";
    }
    if (value && (type === "email" || el.getAttribute("type") === "email") && !looksLikeEmail(value)) {
      return el.getAttribute("data-ep-error-invalid") || "Enter a valid email";
    }
  }
  return null;
}

export function announceFormError(form: HTMLFormElement, message: string): void {
  const page = form.ownerDocument;
  let live = form.querySelector("[data-ep-form-errors]") as HTMLElement | null;
  if (!live) {
    live = page.createElement("p");
    live.setAttribute("data-ep-form-errors", "true");
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");
    form.prepend(live);
  }
  live.textContent = message;
}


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
