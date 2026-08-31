import type { GameContext, GameInstance } from "./types.ts";
import { resolveOutcome } from "./resolve-outcome.ts";
import {
  GROUND_Y,
  SLING,
  circleHitsBlock,
  launchFromPull,
  makeLayout,
  stepShot,
  toppleFrom,
  toppledCount,
  type Shot,
  type SmashBlock,
} from "./slingshot-smash-sim.ts";
import type { SlingshotSmashConfig } from "./slingshot-smash.ts";

const STEP = 1 / 60;
const VIEW_W = 360;
const VIEW_H = 480;
const FADE_MS = 180;
const IDLE_MS = 20_000;
const BALL_R = 10;

export function mountSlingshotSmash(ctx: GameContext<SlingshotSmashConfig>): GameInstance {
  const root = ctx.root;
  const doc = root.ownerDocument;
  root.replaceChildren();

  const shotsMax = Math.min(5, Math.max(1, Math.round(ctx.config.shots || 3)));
  const blocks: SmashBlock[] = makeLayout(ctx.config.layout);
  let left = shotsMax;
  let shot: Shot | null = null;
  let pulling = false;
  let pullX = SLING.x;
  let pullY = SLING.y;

  const wrap = doc.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;";
  const live = doc.createElement("div");
  live.setAttribute("aria-live", "polite");
  live.style.cssText = "min-height:1.2em;color:var(--ep-color-text);";
  const status = doc.createElement("div");
  status.style.cssText = `color:var(--ep-color-text);font-family:"${ctx.theme.fonts.body.family}",system-ui,sans-serif;`;

  const canvas = doc.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW_W * dpr);
  canvas.height = Math.round(VIEW_H * dpr);
  canvas.style.cssText = `width:min(100%,${VIEW_W}px);height:auto;touch-action:none;cursor:pointer;background:var(--ep-color-background);`;
  const gfx = canvas.getContext("2d");

  const skip = doc.createElement("button");
  skip.type = "button";
  skip.textContent = ctx.t("Skip and claim my reward");
  skip.style.cssText = buttonCss(ctx);
  const claim = doc.createElement("button");
  claim.type = "button";
  claim.textContent = ctx.t("Claim");
  claim.style.cssText = `${buttonCss(ctx)};display:none;`;

  wrap.append(status, live, canvas, claim, skip);
  root.appendChild(wrap);

  let acc = 0;
  let last = performance.now();
  let raf = 0;
  let fadeTimer = 0;
  let started = false;
  let finished = false;
  let paused = false;

  const paint = () => {
    if (!gfx) return;
    gfx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gfx.fillStyle = ctx.theme.colors.background;
    gfx.fillRect(0, 0, VIEW_W, VIEW_H);
    gfx.fillStyle = ctx.theme.colors.text;
    gfx.fillRect(0, GROUND_Y, VIEW_W, 4);
    gfx.fillStyle = ctx.theme.colors.accent;
    for (const block of blocks) {
      gfx.save();
      gfx.translate(block.x + block.w / 2, block.y + block.h / 2);
      gfx.rotate(block.tilt);
      gfx.fillRect(-block.w / 2, -block.h / 2, block.w, block.h);
      gfx.restore();
    }
    gfx.beginPath();
    gfx.arc(SLING.x, SLING.y, 7, 0, Math.PI * 2);
    gfx.fillStyle = ctx.theme.colors.accentForeground;
    gfx.fill();
    if (pulling) {
      gfx.beginPath();
      gfx.moveTo(SLING.x, SLING.y);
      gfx.lineTo(pullX, pullY);
      gfx.strokeStyle = ctx.theme.colors.text;
      gfx.lineWidth = 2;
      gfx.stroke();
    }
    const ball = shot && shot.live ? shot : pulling ? { x: pullX, y: pullY } : { x: SLING.x, y: SLING.y };
    gfx.beginPath();
    gfx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    gfx.fillStyle = ctx.theme.colors.accent;
    gfx.fill();
  };

  const overlay = () => {
    status.textContent = `${left} · ${toppledCount(blocks)}`;
    live.textContent = ctx.config.prompt || ctx.t("Drag back and release");
  };

  const ended = () => left <= 0 || toppledCount(blocks) === blocks.length;

  const finish = () => {
    if (finished) return;
    finished = true;
    paused = true;
    if (raf) cancelAnimationFrame(raf);
    const score = toppledCount(blocks);
    const picked = smashOutcome(ctx.config, score);
    live.textContent = String(score);
    claim.style.display = "";
    skip.disabled = true;
    ctx.emit({ type: "complete", result: picked.result, score, outcomeKey: picked.outcomeKey });
  };

  const ensureStart = () => {
    if (started) return;
    started = true;
    ctx.emit({ type: "start" });
  };

  const tick = (now: number) => {
    if (paused || finished) return;
    const raw = (now - last) / 1000;
    last = now;
    acc += Math.min(0.05, Math.max(0, raw));
    while (acc >= STEP) {
      const flying = shot;
      if (flying?.live) {
        stepShot(flying, STEP, VIEW_W, VIEW_H);
        const hit = blocks.findIndex((block) => circleHitsBlock(flying.x, flying.y, BALL_R, block));
        if (hit >= 0) {
          toppleFrom(blocks, hit);
          flying.live = false;
        }
        if (!flying.live) {
          left -= 1;
          shot = null;
        }
      }
      acc -= STEP;
    }
    paint();
    overlay();
    if (ended() && !shot?.live) {
      ensureStart();
      claim.style.display = "";
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  const point = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / Math.max(1, box.width)) * VIEW_W,
      y: ((event.clientY - box.top) / Math.max(1, box.height)) * VIEW_H,
    };
  };

  const onDown = (event: PointerEvent) => {
    if (finished || shot?.live || left <= 0) return;
    const p = point(event);
    const dx = p.x - SLING.x;
    const dy = p.y - SLING.y;
    if (dx * dx + dy * dy > 50 * 50) return;
    pulling = true;
    pullX = p.x;
    pullY = p.y;
    ensureStart();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      /* linkedom */
    }
  };

  const onMove = (event: PointerEvent) => {
    if (!pulling) return;
    const p = point(event);
    const dx = p.x - SLING.x;
    const dy = p.y - SLING.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const cap = Math.min(90, dist);
    pullX = SLING.x + (dx / dist) * cap;
    pullY = SLING.y + (dy / dist) * cap;
  };

  const onUp = () => {
    if (!pulling || finished) return;
    pulling = false;
    shot = launchFromPull(pullX, pullY);
    pullX = SLING.x;
    pullY = SLING.y;
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerleave", onUp);

  const onVis = () => {
    if (doc.visibilityState === "hidden") {
      paused = true;
      if (raf) cancelAnimationFrame(raf);
      return;
    }
    if (finished || ctx.prefersReducedMotion) return;
    paused = false;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  doc.addEventListener("visibilitychange", onVis);

  skip.addEventListener("click", () => {
    ensureStart();
    finish();
  });
  claim.addEventListener("click", () => {
    ensureStart();
    finish();
  });

  overlay();
  paint();
  const idle = window.setTimeout(() => {
    if (!finished) {
      ensureStart();
      finish();
    }
  }, IDLE_MS);

  if (ctx.prefersReducedMotion) {
    canvas.style.transition = `opacity ${FADE_MS}ms ease`;
    canvas.style.opacity = "0";
    claim.style.display = "";
    fadeTimer = window.setTimeout(() => {
      ensureStart();
      finish();
    }, FADE_MS);
  } else {
    raf = requestAnimationFrame(tick);
  }

  return {
    destroy() {
      finished = true;
      paused = true;
      if (raf) cancelAnimationFrame(raf);
      if (fadeTimer) window.clearTimeout(fadeTimer);
      window.clearTimeout(idle);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onUp);
      doc.removeEventListener("visibilitychange", onVis);
      root.replaceChildren();
    },
    pause() {
      paused = true;
      if (raf) cancelAnimationFrame(raf);
    },
    resume() {
      if (finished || ctx.prefersReducedMotion) return;
      paused = false;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
  };
}

export function smashOutcome(config: SlingshotSmashConfig, score: number) {
  if (config.mode === "scoreTiers") {
    const fallbackKey = config.fallbackRewardId || "fallback";
    return resolveOutcome(
      {
        mode: "tiers",
        tiers: (config.tiers || []).map((row) => ({
          minScore: Number.isFinite(row.minScore) ? Number(row.minScore) : 0,
          key: row.rewardId || row.key,
        })),
        fallbackKey,
      },
      { score },
    );
  }
  return resolveOutcome(
    { mode: "always", outcomeKey: config.fallbackRewardId || "win" },
    { score },
  );
}

function buttonCss(ctx: GameContext<SlingshotSmashConfig>): string {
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
