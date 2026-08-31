import type { ConfigField } from "@email-popup/schema";
import { resolveOutcome } from "./resolve-outcome.ts";
import type { GameContext, GameInstance, GameModule } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type MysteryBoxConfig = {
  boxCount: number;
  boxImage?: string;
  outcomes: OutcomeRow[];
  randomizeOutcomeOrder: boolean;
  prompt: string;
  revealAnimation: "flip" | "lift" | "shake-then-open";
  seed?: number;
};

const IDLE_MS = 20_000;
const REVEAL_MS = 600;

export const mysteryBox: GameModule<MysteryBoxConfig> = {
  id: "mystery_box",
  version: 1,
  meta: {
    name: "Mystery Box",
    description: "Pick a box to reveal a discount.",
    category: "choice",
    thumbnail: "mystery_box.svg",
    recommendedHeightPx: 220,
    supportsTiers: false,
  },
  configSchema: [
    { key: "boxCount", type: "number", label: "Boxes", min: 2, max: 6, step: 1 },
    { key: "boxImage", type: "image", label: "Box image" },
    { key: "outcomes", type: "outcome_list", label: "Outcomes", minItems: 1, maxItems: 12 },
    { key: "randomizeOutcomeOrder", type: "toggle", label: "Shuffle what the other boxes show" },
    {
      key: "prompt",
      type: "text",
      label: "Prompt",
      maxLength: 80,
    },
    {
      key: "revealAnimation",
      type: "select",
      label: "Reveal",
      options: [
        { value: "flip", label: "Flip" },
        { value: "lift", label: "Lift" },
        { value: "shake-then-open", label: "Shake then open" },
      ],
    },
  ],
  defaultConfig: {
    boxCount: 3,
    outcomes: [
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "s2", label: "Free shipping", weight: 0 },
      { key: "s3", label: "5% OFF", weight: 0 },
    ],
    randomizeOutcomeOrder: true,
    prompt: "Pick one to reveal your discount",
    revealAnimation: "flip",
  },
  validate(config) {
    const errors: string[] = [];
    if (config.boxCount < 2 || config.boxCount > 6) errors.push("Boxes must be 2–6.");
    if (!Array.isArray(config.outcomes) || config.outcomes.length < 1) {
      errors.push("Add at least one outcome.");
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount(ctx) {
    return mountMysteryBox(ctx);
  },
};

export default mysteryBox;

function mountMysteryBox(ctx: GameContext<MysteryBoxConfig>): GameInstance {
  const root = ctx.root;
  const doc = root.ownerDocument;
  root.replaceChildren();
  const count = Math.min(6, Math.max(2, Math.round(ctx.config.boxCount || 3)));
  const outcomes = ctx.config.outcomes?.length ? ctx.config.outcomes : mysteryBox.defaultConfig.outcomes;

  const wrap = doc.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;gap:12px;width:100%;perspective:800px;";
  const prompt = doc.createElement("p");
  prompt.textContent = ctx.config.prompt || ctx.t("Pick one to reveal your discount");
  prompt.style.cssText = `margin:0;color:var(--ep-color-text);font-family:"${ctx.theme.fonts.body.family}",system-ui,sans-serif;`;
  const live = doc.createElement("div");
  live.setAttribute("aria-live", "polite");
  const grid = doc.createElement("div");
  const columns = ctx.isMobile && count > 3 ? 2 : count;
  grid.style.cssText = `display:flex;flex-wrap:wrap;gap:10px;justify-content:center;`;
  wrap.append(prompt, live, grid);
  root.appendChild(wrap);

  let done = false;
  let timer = 0;
  const buttons: HTMLButtonElement[] = [];
  const onPick = (index: number) => {
    if (done) return;
    done = true;
    buttons.forEach((b) => {
      b.disabled = true;
    });
    const picked = resolveOutcome(
      { mode: "weighted", outcomes: outcomes.map((row) => ({ key: row.key, weight: row.weight })) },
      { seed: ctx.config.seed },
    );
    const win = outcomes.find((row) => row.key === picked.outcomeKey) ?? outcomes[0]!;
    const others = decoyLabels(outcomes, win.key, count - 1, ctx.config.randomizeOutcomeOrder, ctx.config.seed);
    ctx.emit({ type: "start" });
    revealBox(buttons[index]!, win.label, ctx, true);
    let decoy = 0;
    buttons.forEach((button, i) => {
      if (i === index) return;
      button.style.opacity = "0.45";
      revealBox(button, others[decoy] || "", ctx, false);
      decoy += 1;
    });
    const finish = () => {
      live.textContent = win.label;
      ctx.emit({ type: "complete", result: picked.result, outcomeKey: picked.outcomeKey });
    };
    if (ctx.prefersReducedMotion) finish();
    else timer = window.setTimeout(finish, REVEAL_MS);
  };

  for (let i = 0; i < count; i += 1) {
    const button = doc.createElement("button");
    button.type = "button";
    button.style.cssText = boxCss(ctx, columns);
    paintFace(button, ctx, "?");
    button.addEventListener("click", () => onPick(i));
    buttons.push(button);
    grid.appendChild(button);
  }

  const idle = window.setTimeout(() => onPick(0), IDLE_MS);

  return {
    destroy() {
      window.clearTimeout(idle);
      if (timer) window.clearTimeout(timer);
      root.replaceChildren();
    },
  };
}

function decoyLabels(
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

function paintFace(button: HTMLButtonElement, ctx: GameContext<MysteryBoxConfig>, label: string): void {
  button.replaceChildren();
  if (ctx.config.boxImage && label === "?") {
    const img = button.ownerDocument.createElement("img");
    img.src = ctx.config.boxImage;
    img.alt = "";
    img.style.cssText = "width:100%;height:100%;object-fit:cover;pointer-events:none;";
    button.appendChild(img);
    return;
  }
  const span = button.ownerDocument.createElement("span");
  span.textContent = label;
  button.appendChild(span);
}

function revealBox(
  button: HTMLButtonElement,
  label: string,
  ctx: GameContext<MysteryBoxConfig>,
  chosen: boolean,
): void {
  const motion = ctx.config.revealAnimation;
  if (!ctx.prefersReducedMotion) {
    if (motion === "lift") button.style.transition = `transform ${REVEAL_MS}ms ease`;
    if (motion === "flip" || motion === "shake-then-open") {
      button.style.transition = `transform ${REVEAL_MS}ms ease`;
      button.style.transform = chosen ? "rotateY(180deg)" : "rotateY(12deg)";
    }
    if (motion === "lift" && chosen) button.style.transform = "translateY(-12px)";
    if (motion === "shake-then-open" && chosen) {
      button.style.transform = "rotate(-8deg)";
      window.setTimeout(() => {
        button.style.transform = "rotateY(180deg)";
      }, 180);
    }
  }
  window.setTimeout(
    () => {
      paintFace(button, ctx, label || "?");
      button.style.transform = "none";
    },
    ctx.prefersReducedMotion ? 0 : REVEAL_MS,
  );
}

function boxCss(ctx: GameContext<MysteryBoxConfig>, columns: number): string {
  const width = columns <= 2 ? "46%" : "30%";
  return [
    `min-width:44px`,
    `min-height:88px`,
    `width:${width}`,
    `max-width:120px`,
    `flex:1 1 ${width}`,
    `background:var(--ep-color-accent)`,
    `color:var(--ep-color-accentForeground)`,
    `border:0`,
    `border-radius:${ctx.theme.radius.base}px`,
    `font-size:28px`,
    `font-weight:700`,
    `cursor:pointer`,
    `font-family:"${ctx.theme.fonts.display.family}",system-ui,sans-serif`,
  ].join(";");
}
