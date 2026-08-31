import type { GameContext, GameInstance } from "./types.ts";
import { resolveOutcome } from "./resolve-outcome.ts";
import { easeOutCubic } from "./spin-wheel-math.ts";
import { columnForBucket, scriptedSteps } from "./plinko-math.ts";
import type { PlinkoConfig } from "./plinko.ts";

const IDLE_MS = 20_000;
const VB_W = 100;
const VB_H = 120;

export function mountPlinko(ctx: GameContext<PlinkoConfig>): GameInstance {
  const root = ctx.root;
  const doc = root.ownerDocument;
  root.replaceChildren();

  const rows = Math.min(12, Math.max(6, Math.round(ctx.config.rows || 9)));
  const buckets = (ctx.config.buckets?.length ? ctx.config.buckets : []).slice(0, 7);
  const duration = Math.max(800, ctx.config.dropDurationMs || 4000);
  const pegStyle = ctx.config.pegStyle === "diamond" ? "diamond" : "circle";

  const wrap = doc.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:12px;width:100%;";
  const live = doc.createElement("div");
  live.setAttribute("aria-live", "polite");
  live.style.cssText = "min-height:1.2em;color:var(--ep-color-text);";

  const stage = doc.createElement("div");
  const size = ctx.isMobile ? 260 : 300;
  stage.style.cssText = `position:relative;width:${size}px;max-width:100%;`;

  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${VB_W} ${VB_H}`);
  svg.style.cssText = "width:100%;height:auto;display:block;";
  paintBoard(svg, rows, buckets.length || 3, pegStyle, ctx);

  const ball = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
  ball.setAttribute("r", "3.2");
  ball.setAttribute("fill", "var(--ep-color-accent)");
  const start = pointOnPath(0, rows, buckets.length || 3, Array(rows).fill("L"));
  ball.setAttribute("cx", String(start.x));
  ball.setAttribute("cy", String(start.y));
  svg.appendChild(ball);

  const button = doc.createElement("button");
  button.type = "button";
  button.textContent = ctx.config.prompt || ctx.t("Tap to drop");
  button.style.cssText = buttonCss(ctx);

  wrap.append(live, stage, button);
  stage.appendChild(svg);
  root.appendChild(wrap);

  let raf = 0;
  let dropping = false;
  let finished = false;

  const drop = () => {
    if (dropping || finished) return;
    dropping = true;
    button.disabled = true;
    const picked = resolveOutcome(
      { mode: "weighted", outcomes: buckets.map((row) => ({ key: row.key, weight: row.weight })) },
      { seed: ctx.config.seed },
    );
    const index = Math.max(0, buckets.findIndex((row) => row.key === picked.outcomeKey));
    const steps = scriptedSteps(rows, Math.max(3, buckets.length), index < 0 ? 0 : index, ctx.config.seed);
    const win = buckets[index < 0 ? 0 : index];
    ctx.emit({ type: "start" });

    const finish = () => {
      dropping = false;
      finished = true;
      const end = pointOnPath(rows, rows, Math.max(3, buckets.length), steps);
      ball.setAttribute("cx", String(end.x));
      ball.setAttribute("cy", String(end.y));
      live.textContent = win?.label || picked.outcomeKey;
      ctx.emit({ type: "complete", result: picked.result, outcomeKey: picked.outcomeKey });
    };

    if (ctx.prefersReducedMotion) {
      finish();
      return;
    }

    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const eased = easeOutCubic(t);
      const along = eased * rows;
      const i = Math.min(rows, Math.floor(along));
      const frac = along - i;
      const a = pointOnPath(i, rows, Math.max(3, buckets.length), steps);
      const b = pointOnPath(Math.min(rows, i + 1), rows, Math.max(3, buckets.length), steps);
      const bounce = Math.sin(frac * Math.PI) * 2.4;
      ball.setAttribute("cx", String(a.x + (b.x - a.x) * frac));
      ball.setAttribute("cy", String(a.y + (b.y - a.y) * frac + bounce));
      ctx.emit({ type: "progress", value: t });
      if (t < 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      finish();
    };
    raf = requestAnimationFrame(tick);
  };

  button.addEventListener("click", drop);
  svg.addEventListener("click", drop);
  const idle = window.setTimeout(drop, IDLE_MS);

  return {
    destroy() {
      finished = true;
      button.removeEventListener("click", drop);
      svg.removeEventListener("click", drop);
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(idle);
      root.replaceChildren();
    },
  };
}

function pointOnPath(
  step: number,
  rows: number,
  bucketCount: number,
  steps: Array<"L" | "R">,
): { x: number; y: number } {
  let rights = 0;
  for (let i = 0; i < step; i += 1) if (steps[i] === "R") rights += 1;
  const pegTop = 10;
  const pegBot = 92;
  const y = pegTop + (step / Math.max(1, rows)) * (pegBot - pegTop);
  const mid = VB_W / 2;
  const dx = 72 / Math.max(1, rows);
  const net = 2 * rights - step;
  return { x: mid + net * (dx / 2), y };
}

function paintBoard(
  svg: SVGSVGElement,
  rows: number,
  bucketCount: number,
  pegStyle: "circle" | "diamond",
  ctx: GameContext<PlinkoConfig>,
): void {
  const ns = "http://www.w3.org/2000/svg";
  const pegTop = 10;
  const pegBot = 92;
  const mid = VB_W / 2;
  const dx = 72 / Math.max(1, rows);
  for (let r = 0; r < rows; r += 1) {
    const y = pegTop + ((r + 0.5) / rows) * (pegBot - pegTop);
    const count = r + 1;
    const span = ((count - 1) / 2) * dx;
    for (let c = 0; c < count; c += 1) {
      const x = mid - span + c * dx;
      if (pegStyle === "diamond") {
        const peg = ctx.root.ownerDocument.createElementNS(ns, "rect");
        peg.setAttribute("x", String(x - 1.4));
        peg.setAttribute("y", String(y - 1.4));
        peg.setAttribute("width", "2.8");
        peg.setAttribute("height", "2.8");
        peg.setAttribute("fill", "var(--ep-color-text)");
        peg.setAttribute("transform", `rotate(45 ${x} ${y})`);
        svg.appendChild(peg);
      } else {
        const peg = ctx.root.ownerDocument.createElementNS(ns, "circle");
        peg.setAttribute("cx", String(x));
        peg.setAttribute("cy", String(y));
        peg.setAttribute("r", "1.6");
        peg.setAttribute("fill", "var(--ep-color-text)");
        svg.appendChild(peg);
      }
    }
  }
  const n = Math.max(3, bucketCount);
  const width = 72 / n;
  for (let b = 0; b < n; b += 1) {
    const col = columnForBucket(rows, n, b);
    const x = mid + (2 * col - rows) * (dx / 2) - width / 2;
    const slot = ctx.root.ownerDocument.createElementNS(ns, "rect");
    slot.setAttribute("x", String(x));
    slot.setAttribute("y", "96");
    slot.setAttribute("width", String(Math.max(6, width - 1)));
    slot.setAttribute("height", "18");
    slot.setAttribute("rx", String(Math.min(4, ctx.theme.radius.base)));
    slot.setAttribute("fill", "var(--ep-color-accent)");
    slot.setAttribute("opacity", b % 2 ? "0.55" : "0.9");
    svg.appendChild(slot);
  }
}

function buttonCss(ctx: GameContext<PlinkoConfig>): string {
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
