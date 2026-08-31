import type { GameContext, GameInstance } from "./types.ts";
import { resolveOutcome } from "./resolve-outcome.ts";
import { clearedPercent } from "./scratch-card-math.ts";
import type { ScratchCardConfig } from "./scratch-card.ts";

const IDLE_MS = 20_000;
const SAMPLE_MS = 150;
const SAMPLE_STEP = 8;
const FADE_MS = 280;

export function mountScratchCard(ctx: GameContext<ScratchCardConfig>): GameInstance {
  const root = ctx.root;
  const doc = root.ownerDocument;
  root.replaceChildren();

  const outcomes = ctx.config.outcomes?.length ? ctx.config.outcomes : [];
  const picked = resolveOutcome(
    { mode: "weighted", outcomes: outcomes.map((row) => ({ key: row.key, weight: row.weight })) },
    { seed: ctx.config.seed },
  );
  const win = outcomes.find((row) => row.key === picked.outcomeKey) ?? outcomes[0];
  const prize = ctx.config.revealText || win?.label || "";

  const wrap = doc.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:12px;width:100%;";

  const live = doc.createElement("div");
  live.setAttribute("aria-live", "polite");
  live.style.cssText = "min-height:1.2em;color:var(--ep-color-text);";

  const stage = doc.createElement("div");
  const width = ctx.isMobile ? 260 : 300;
  const height = Math.round(width * 0.62);
  stage.style.cssText = `position:relative;width:${width}px;max-width:100%;height:${height}px;border-radius:${ctx.theme.radius.base}px;overflow:hidden;`;

  const prizeLayer = doc.createElement("div");
  prizeLayer.textContent = prize;
  prizeLayer.style.cssText = [
    "position:absolute",
    "inset:0",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "background:var(--ep-color-background)",
    "color:var(--ep-color-text)",
    `font-family:"${ctx.theme.fonts.display.family}",system-ui,sans-serif`,
    "font-weight:700",
    "font-size:22px",
  ].join(";");

  const canvas = doc.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:pointer;";
  canvas.setAttribute("aria-hidden", "true");

  const reveal = doc.createElement("button");
  reveal.type = "button";
  reveal.textContent = ctx.t("Reveal");
  reveal.style.cssText = buttonCss(ctx);

  wrap.append(live, stage, reveal);
  stage.append(prizeLayer, canvas);
  root.appendChild(wrap);

  const foil = canvas.getContext("2d");
  paintFoil(foil, canvas, ctx);

  let started = false;
  let finished = false;
  let scratching = false;
  let lastX = 0;
  let lastY = 0;
  let sampleTimer = 0;
  const radius = Math.max(8, ctx.config.scratchRadius || 22);
  const threshold = ctx.config.autoRevealAtPercent ?? 55;

  if (ctx.config.hintAnimation && !ctx.prefersReducedMotion) {
    canvas.style.animation = "ep-scratch-hint 1.6s ease-in-out infinite";
    const style = doc.createElement("style");
    style.textContent =
      "@keyframes ep-scratch-hint{0%,100%{opacity:1}50%{opacity:.82}}";
    wrap.appendChild(style);
  }

  const emitStart = () => {
    if (started) return;
    started = true;
    ctx.emit({ type: "start" });
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    scratching = false;
    if (sampleTimer) window.clearInterval(sampleTimer);
    canvas.style.pointerEvents = "none";
    canvas.style.transition = `opacity ${ctx.prefersReducedMotion ? 0 : FADE_MS}ms ease`;
    canvas.style.opacity = "0";
    canvas.style.animation = "none";
    reveal.disabled = true;
    live.textContent = prize;
    ctx.emit({ type: "complete", result: picked.result, outcomeKey: picked.outcomeKey });
  };

  const sample = () => {
    if (!foil || finished) return;
    try {
      const shot = foil.getImageData(0, 0, canvas.width, canvas.height);
      if (clearedPercent(shot.data, SAMPLE_STEP) >= threshold) finish();
    } catch {
      /* tainted canvas — Reveal button still works */
    }
  };

  const point = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / Math.max(1, box.width)) * canvas.width;
    const y = ((event.clientY - box.top) / Math.max(1, box.height)) * canvas.height;
    return { x, y };
  };

  const stamp = (x: number, y: number, fromX: number, fromY: number) => {
    if (!foil) return;
    foil.save();
    foil.globalCompositeOperation = "destination-out";
    foil.lineCap = "round";
    foil.lineJoin = "round";
    foil.lineWidth = radius * 2 * dpr;
    foil.beginPath();
    foil.moveTo(fromX, fromY);
    foil.lineTo(x, y);
    foil.stroke();
    foil.beginPath();
    foil.arc(x, y, radius * dpr, 0, Math.PI * 2);
    foil.fill();
    foil.restore();
  };

  const onDown = (event: PointerEvent) => {
    if (finished) return;
    emitStart();
    scratching = true;
    canvas.style.animation = "none";
    const p = point(event);
    lastX = p.x;
    lastY = p.y;
    stamp(p.x, p.y, p.x, p.y);
    if (sampleTimer) window.clearInterval(sampleTimer);
    sampleTimer = window.setInterval(sample, SAMPLE_MS);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      /* linkedom / old browsers */
    }
  };

  const onMove = (event: PointerEvent) => {
    if (!scratching || finished) return;
    const p = point(event);
    stamp(p.x, p.y, lastX, lastY);
    lastX = p.x;
    lastY = p.y;
  };

  const onUp = () => {
    scratching = false;
    if (sampleTimer) {
      window.clearInterval(sampleTimer);
      sampleTimer = 0;
    }
    sample();
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerleave", onUp);
  reveal.addEventListener("click", () => {
    emitStart();
    finish();
  });

  const idle = window.setTimeout(() => {
    if (!finished) {
      emitStart();
      finish();
    }
  }, IDLE_MS);

  return {
    destroy() {
      finished = true;
      window.clearTimeout(idle);
      if (sampleTimer) window.clearInterval(sampleTimer);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onUp);
      root.replaceChildren();
    },
  };
}

function paintFoil(
  foil: CanvasRenderingContext2D | null,
  canvas: HTMLCanvasElement,
  ctx: GameContext<ScratchCardConfig>,
): void {
  if (!foil) return;
  const w = canvas.width;
  const h = canvas.height;
  const src = ctx.config.coverImage;
  if (src) {
    const img = ctx.root.ownerDocument.createElement("img");
    img.onload = () => {
      foil.drawImage(img, 0, 0, w, h);
    };
    img.onerror = () => fillPattern(foil, w, h, ctx);
    img.src = src;
    return;
  }
  fillPattern(foil, w, h, ctx);
}

function fillPattern(
  foil: CanvasRenderingContext2D,
  w: number,
  h: number,
  ctx: GameContext<ScratchCardConfig>,
): void {
  foil.fillStyle = ctx.theme.colors.accent;
  foil.fillRect(0, 0, w, h);
  foil.strokeStyle = ctx.theme.colors.accentForeground;
  foil.lineWidth = Math.max(6, Math.round(w / 28));
  for (let x = -h; x < w + h; x += foil.lineWidth * 2) {
    foil.beginPath();
    foil.moveTo(x, 0);
    foil.lineTo(x + h, h);
    foil.stroke();
  }
}

function buttonCss(ctx: GameContext<ScratchCardConfig>): string {
  return [
    "min-height:44px",
    "min-width:44px",
    "padding:10px 18px",
    "border:0",
    "cursor:pointer",
    `border-radius:${ctx.theme.radius.base}px`,
    "background:var(--ep-color-accent)",
    "color:var(--ep-color-accentForeground)",
    `font-family:"${ctx.theme.fonts.body.family}",system-ui,sans-serif`,
    "font-weight:600",
  ].join(";");
}
