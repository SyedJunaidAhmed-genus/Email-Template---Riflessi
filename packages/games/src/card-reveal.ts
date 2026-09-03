import { resolveOutcome } from "./resolve-outcome.ts";
import type { GameEvent, GameInstance } from "./types.ts";
import type { ThemeTokens } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type RevealAnimation = "flip" | "lift" | "shake-then-open";

export type CardRevealOptions = {
  count: number;
  columns: number;
  backImage?: string;
  backLabel?: string;
  outcomes: OutcomeRow[];
  randomizeOrder: boolean;
  prompt: string;
  revealAnimation: RevealAnimation;
  seed?: number;
  allowMultiplePicks?: boolean;
  cardMinHeightPx?: number;
};

const IDLE_MS = 20_000;
const REVEAL_MS = 600;

export function mountCardReveal(input: {
  root: HTMLElement;
  theme: ThemeTokens;
  prefersReducedMotion: boolean;
  emit: (event: GameEvent) => void;
  options: CardRevealOptions;
}): GameInstance {
  const root = input.root;
  const doc = root.ownerDocument;
  const opt = input.options;
  const count = Math.max(1, Math.round(opt.count));
  const columns = Math.max(1, Math.round(opt.columns));
  const outcomes = opt.outcomes.length ? opt.outcomes : [{ key: "win", label: "10% OFF", weight: 100 }];
  root.replaceChildren();

  const wrap = doc.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;gap:12px;width:100%;perspective:800px;";
  const prompt = doc.createElement("p");
  prompt.textContent = opt.prompt;
  prompt.style.cssText = `margin:0;color:var(--ep-color-text);font-family:"${input.theme.fonts.body.family}",system-ui,sans-serif;`;
  const live = doc.createElement("div");
  live.setAttribute("aria-live", "polite");
  const grid = doc.createElement("div");
  grid.style.cssText = `display:flex;flex-wrap:wrap;gap:10px;justify-content:center;`;
  wrap.append(prompt, live, grid);
  root.appendChild(wrap);

  let picks = 0;
  let destroyed = false;
  const timers: number[] = [];
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (!destroyed) fn();
    }, ms);
    timers.push(id);
  };
  const buttons: HTMLButtonElement[] = [];
  const onPick = (index: number) => {
    if (destroyed) return;
    if (buttons[index]?.dataset.epOpen === "1") return;
    if (picks > 0 && !opt.allowMultiplePicks) return;
    const first = picks === 0;
    picks += 1;
    const picked = resolveOutcome(
      { mode: "weighted", outcomes: outcomes.map((row) => ({ key: row.key, weight: row.weight })) },
      { seed: opt.seed },
    );
    const win = outcomes.find((row) => row.key === picked.outcomeKey) ?? outcomes[0]!;
    const others = decoyLabels(outcomes, win.key, count - 1, opt.randomizeOrder, opt.seed);
    if (first) input.emit({ type: "start" });
    revealCard(buttons[index]!, win.label, input, opt, true, later);
    buttons[index]!.dataset.epOpen = "1";
    if (!opt.allowMultiplePicks) {
      let decoy = 0;
      buttons.forEach((button, i) => {
        button.disabled = true;
        if (i === index) return;
        button.style.opacity = "0.45";
        revealCard(button, others[decoy] || "", input, opt, false, later);
        decoy += 1;
      });
    }
    const finish = () => {
      live.textContent = win.label;
      if (first) input.emit({ type: "complete", result: picked.result, outcomeKey: picked.outcomeKey });
    };
    if (input.prefersReducedMotion) finish();
    else later(finish, REVEAL_MS);
  };

  for (let i = 0; i < count; i += 1) {
    const button = doc.createElement("button");
    button.type = "button";
    button.style.cssText = cardCss(input.theme, columns, opt.cardMinHeightPx ?? 88);
    paintFace(button, opt, opt.backLabel || "?");
    button.addEventListener("click", () => onPick(i));
    buttons.push(button);
    grid.appendChild(button);
  }

  const idle = window.setTimeout(() => onPick(0), IDLE_MS);

  return {
    destroy() {
      destroyed = true;
      window.clearTimeout(idle);
      timers.forEach((id) => window.clearTimeout(id));
      root.replaceChildren();
    },
  };
}

export function decoyLabels(
  outcomes: OutcomeRow[],
  winKey: string,
  need: number,
  shuffle: boolean,
  seed?: number,
): string[] {
  const rest = outcomes.filter((row) => row.key !== winKey).map((row) => row.label);
  const pool = rest.length ? rest : outcomes.map((row) => row.label);
  const ordered = shuffle ? seededShuffle(pool, seed) : pool.slice();
  const out: string[] = [];
  for (let i = 0; i < need; i += 1) out.push(ordered[i % ordered.length] || "");
  return out;
}

function seededShuffle(items: string[], seed?: number): string[] {
  const copy = items.slice();
  let a = (seed ?? 1) >>> 0;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    a = (a + 0x6d2b79f5) >>> 0;
    const j = a % (i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function paintFace(button: HTMLButtonElement, opt: CardRevealOptions, label: string): void {
  button.replaceChildren();
  if (opt.backImage && label === (opt.backLabel || "?")) {
    const img = button.ownerDocument.createElement("img");
    img.src = opt.backImage;
    img.alt = "";
    img.style.cssText = "width:100%;height:100%;object-fit:cover;pointer-events:none;";
    button.appendChild(img);
    return;
  }
  const span = button.ownerDocument.createElement("span");
  span.textContent = label;
  button.appendChild(span);
}

function revealCard(
  button: HTMLButtonElement,
  label: string,
  input: { prefersReducedMotion: boolean },
  opt: CardRevealOptions,
  chosen: boolean,
  later: (fn: () => void, ms: number) => void,
): void {
  const motion = opt.revealAnimation;
  if (!input.prefersReducedMotion) {
    button.style.transition = `transform ${REVEAL_MS}ms ease`;
    if (motion === "flip" || motion === "shake-then-open") {
      button.style.transform = chosen ? "rotateY(180deg)" : "rotateY(12deg)";
    }
    if (motion === "lift" && chosen) button.style.transform = "translateY(-12px)";
    if (motion === "shake-then-open" && chosen) {
      button.style.transform = "rotate(-8deg)";
      later(() => {
        button.style.transform = "rotateY(180deg)";
      }, 180);
    }
  }
  later(
    () => {
      paintFace(button, opt, label || opt.backLabel || "?");
      button.style.transform = "none";
    },
    input.prefersReducedMotion ? 0 : REVEAL_MS,
  );
}

function cardCss(theme: ThemeTokens, columns: number, minHeight: number): string {
  const basis = `${Math.floor(100 / columns) - 2}%`;
  return [
    `min-width:44px`,
    `min-height:${minHeight}px`,
    `flex:1 1 ${basis}`,
    `max-width:140px`,
    `background:var(--ep-color-accent)`,
    `color:var(--ep-color-accentForeground)`,
    `border:0`,
    `border-radius:${theme.radius.base}px`,
    `font-size:22px`,
    `font-weight:700`,
    `cursor:pointer`,
    `font-family:"${theme.fonts.display.family}",system-ui,sans-serif`,
  ].join(";");
}
