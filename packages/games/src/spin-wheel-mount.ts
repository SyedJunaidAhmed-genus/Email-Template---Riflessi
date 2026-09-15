import type { GameContext, GameInstance } from "./types.ts";
import { resolveOutcome } from "./resolve-outcome.ts";
import {
  easeOutCubic,
  jitterUnitFromSeed,
  sliceIndexForKey,
  sliceLabelPose,
  targetRotationDeg,
} from "./spin-wheel-math.ts";
import type { SpinWheelConfig, WheelSlice } from "./spin-wheel.ts";

const IDLE_LIMIT_MS = 20_000;

export function mountSpinWheel(ctx: GameContext<SpinWheelConfig>): GameInstance {
  const slices = ctx.config.slices?.length ? ctx.config.slices : [];
  const root = ctx.root;
  root.replaceChildren();

  const wrap = el(root, "div");
  wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:12px;width:100%;";

  const live = el(wrap, "div");
  live.setAttribute("aria-live", "polite");
  live.style.cssText = "min-height:1.2em;font-size:14px;color:var(--ep-color-text);";

  const stage = el(wrap, "div");
  const size = ctx.isMobile ? 280 : 320;
  stage.style.cssText = `position:relative;width:${size}px;height:${size}px;max-width:100%;`;

  const pointer = el(stage, "div");
  pointer.setAttribute("aria-hidden", "true");
  const atRight = ctx.config.pointerPosition === "right";
  pointer.style.cssText = atRight
    ? pointerCss("right")
    : pointerCss("top");

  const doc = root.ownerDocument;
  const wheel = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  wheel.setAttribute("viewBox", "0 0 100 100");
  wheel.setAttribute("font-size", "3.4");
  wheel.style.cssText =
    "width:100%;height:100%;transform-origin:50% 50%;display:block;overflow:visible;font-size:3.4px;";
  paintSlices(wheel, slices, ctx);
  stage.appendChild(wheel);

  const button = el(wrap, "button") as HTMLButtonElement;
  button.type = "button";
  button.textContent = ctx.config.buttonLabel || ctx.t("SPIN TO WIN");
  button.style.cssText = buttonCss(ctx);
  button.addEventListener("click", onSpin);

  let raf = 0;
  let settleTimer = 0;
  let idleTimer = 0;
  let faded = 0;
  let spinning = false;
  let finished = false;

  idleTimer = window.setTimeout(() => {
    if (!spinning && !finished) onSpin();
  }, IDLE_LIMIT_MS);

  function onSpin(): void {
    if (spinning || (finished && !ctx.config.allowSecondSpin)) return;
    spinning = true;
    finished = false;
    button.disabled = true;
    const picked = resolveOutcome(
      {
        mode: "weighted",
        outcomes: slices.map((slice) => ({ key: slice.key, weight: slice.weight })),
      },
      { seed: ctx.config.seed },
    );
    const index = sliceIndexForKey(slices, picked.outcomeKey);
    const seed = ctx.config.seed ?? Date.now();
    const { rotation } = targetRotationDeg({
      sliceIndex: index,
      sliceCount: slices.length,
      pointerPosition: ctx.config.pointerPosition,
      jitterUnit: jitterUnitFromSeed(seed),
    });
    const label = slices[index]?.label || picked.outcomeKey;
    ctx.emit({ type: "start" });

    if (ctx.prefersReducedMotion) {
      wheel.style.opacity = "0";
      wheel.style.transition = "opacity 180ms linear";
      faded = window.setTimeout(() => {
        wheel.style.transform = `rotate(${rotation}deg)`;
        wheel.style.opacity = "1";
        finish(picked, label);
      }, 180);
      return;
    }

    const duration = ctx.config.spinDurationMs;
    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const deg = rotation * easeOutCubic(t);
      wheel.style.transform = `rotate(${deg}deg)`;
      ctx.emit({ type: "progress", value: t });
      if (t < 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      settleTimer = window.setTimeout(() => finish(picked, label), ctx.config.settleDelayMs);
    };
    raf = requestAnimationFrame(tick);
  }

  function finish(
    picked: { outcomeKey: string; result: "win" | "lose" },
    label: string,
  ): void {
    spinning = false;
    finished = true;
    live.textContent = label;
    ctx.emit({ type: "complete", result: picked.result, outcomeKey: picked.outcomeKey });
    if (ctx.config.allowSecondSpin) button.disabled = false;
  }

  function destroy(): void {
    button.removeEventListener("click", onSpin);
    if (raf) cancelAnimationFrame(raf);
    if (settleTimer) window.clearTimeout(settleTimer);
    if (idleTimer) window.clearTimeout(idleTimer);
    if (faded) window.clearTimeout(faded);
    root.replaceChildren();
  }

  return { destroy };
}

function paintSlices(
  svg: SVGSVGElement,
  slices: WheelSlice[],
  ctx: GameContext<SpinWheelConfig>,
): void {
  const n = Math.max(slices.length, 1);
  const colors = ctx.theme.colors;
  const doc = svg.ownerDocument;
  const family = ctx.theme.fonts.body.family;
  const fontSize = n <= 6 ? 4.2 : n <= 8 ? 3.4 : 2.8;
  slices.forEach((slice, index) => {
    const a0 = (index / n) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((index + 1) / n) * Math.PI * 2 - Math.PI / 2;
    const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pieSlice(50, 50, 48, a0, a1));
    const accent = slice.colorToken === "accent";
    path.setAttribute("fill", accent ? colors.accent || colors.text : colors.text);
    if (!accent) path.setAttribute("fill-opacity", "0.12");
    path.setAttribute("stroke", colors.text);
    path.setAttribute("stroke-width", "0.7");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    const pose = sliceLabelPose(index, n, 50, 50, 31);
    const label = slice.label.trim();
    const maxChars = n <= 6 ? 14 : n <= 8 ? 10 : 8;
    const size = label.length <= maxChars ? fontSize : Math.max(2.3, fontSize * (maxChars / label.length));
    const text = doc.createElementNS("http://www.w3.org/2000/svg", "text");
    const fill = accent ? colors.accentForeground || colors.background : colors.text;
    text.setAttribute("x", String(pose.x));
    text.setAttribute("y", String(pose.y));
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("dominant-baseline", "middle");
    text.setAttribute("font-size", String(size));
    text.setAttribute("font-family", `"${family}",system-ui,sans-serif`);
    text.setAttribute("font-weight", "700");
    text.setAttribute("transform", `rotate(${pose.rotate} ${pose.x} ${pose.y})`);
    text.setAttribute("fill", fill);
    // Inline !important beats theme `svg text` rules and leftover `all: revert`
    // on storefront pages. SVG px equals a user unit.
    text.style.setProperty("font-size", `${size}px`, "important");
    text.style.setProperty("font-family", `"${family}", system-ui, sans-serif`, "important");
    text.style.setProperty("font-weight", "700", "important");
    text.style.setProperty("fill", fill, "important");
    text.textContent = label;
    svg.appendChild(text);
  });
  const rim = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
  rim.setAttribute("cx", "50");
  rim.setAttribute("cy", "50");
  rim.setAttribute("r", "48");
  rim.setAttribute("fill", "none");
  rim.setAttribute("stroke", colors.text);
  rim.setAttribute("stroke-width", "1.2");
  svg.appendChild(rim);
  const hub = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
  hub.setAttribute("cx", "50");
  hub.setAttribute("cy", "50");
  hub.setAttribute("r", "8");
  hub.setAttribute("fill", colors.background);
  hub.setAttribute("stroke", colors.text);
  hub.setAttribute("stroke-width", "1");
  hub.setAttribute("data-ep-wheel-hub", "true");
  svg.appendChild(hub);
}

function pieSlice(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
}

function el(parent: HTMLElement, tag: string): HTMLElement {
  const node = parent.ownerDocument.createElement(tag);
  parent.appendChild(node);
  return node;
}

function pointerCss(side: "top" | "right"): string {
  const color = "var(--ep-color-text)";
  if (side === "right") {
    return `position:absolute;right:-2px;top:50%;width:0;height:0;transform:translateY(-50%);border-top:10px solid transparent;border-bottom:10px solid transparent;border-right:14px solid ${color};z-index:2;`;
  }
  return `position:absolute;top:-2px;left:50%;width:0;height:0;transform:translateX(-50%);border-left:10px solid transparent;border-right:10px solid transparent;border-top:14px solid ${color};z-index:2;`;
}

function buttonCss(ctx: GameContext<SpinWheelConfig>): string {
  const family = ctx.theme.fonts.display.family;
  return [
    "min-height:44px",
    "min-width:44px",
    "padding:10px 16px",
    "cursor:pointer",
    `background:var(--ep-color-accent)`,
    `color:var(--ep-color-accentForeground)`,
    `font-family:"${family}",system-ui,sans-serif`,
    "font-size:14px",
    "font-weight:600",
    "border:0",
    `border-radius:${ctx.theme.radius.base}px`,
  ].join(";");
}
