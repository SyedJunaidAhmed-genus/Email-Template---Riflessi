import type { GameContext, GameInstance } from "./types.ts";
import { resolveOutcome } from "./resolve-outcome.ts";
import { createWorld, flap, gapRng, HOPPER_TUNING, stepWorld } from "./sky-hopper-sim.ts";
import type { SkyHopperConfig } from "./sky-hopper.ts";

const STEP = 1 / 60;
const VIEW_W = 360;
const VIEW_H = 480;
const FADE_MS = 180;

export function mountSkyHopper(ctx: GameContext<SkyHopperConfig>): GameInstance {
  const root = ctx.root;
  const doc = root.ownerDocument;
  root.replaceChildren();

  const difficulty = ctx.config.difficulty === "normal" ? "normal" : "easy";
  const tuning = HOPPER_TUNING[difficulty];
  const timeLimit = Math.min(30, Math.max(5, ctx.config.timeLimitSeconds || 20));
  const rng = gapRng(ctx.config.seed);

  const wrap = doc.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;";
  const live = doc.createElement("div");
  live.setAttribute("aria-live", "polite");
  live.style.cssText = "min-height:1.2em;color:var(--ep-color-text);";
  const timer = doc.createElement("div");
  timer.style.cssText = `color:var(--ep-color-text);font-family:"${ctx.theme.fonts.body.family}",system-ui,sans-serif;`;

  const canvas = doc.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW_W * dpr);
  canvas.height = Math.round(VIEW_H * dpr);
  canvas.style.cssText = `width:min(100%,${VIEW_W}px);height:auto;touch-action:none;cursor:pointer;background:var(--ep-color-background);`;
  const foil = canvas.getContext("2d");

  const skip = doc.createElement("button");
  skip.type = "button";
  skip.textContent = ctx.t("Skip and claim my reward");
  skip.style.cssText = buttonCss(ctx);

  const claim = doc.createElement("button");
  claim.type = "button";
  claim.textContent = ctx.t("Claim");
  claim.style.cssText = `${buttonCss(ctx)};display:none;`;

  wrap.append(timer, live, canvas, claim, skip);
  root.appendChild(wrap);

  const world = createWorld({ w: VIEW_W, h: VIEW_H, timeLimitSeconds: timeLimit });
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  let fadeTimer = 0;
  let paused = false;
  let started = false;
  let finished = false;
  const nextGap = () => rng();

  const paint = () => {
    if (!foil) return;
    foil.setTransform(dpr, 0, 0, dpr, 0, 0);
    foil.fillStyle = ctx.theme.colors.background;
    foil.fillRect(0, 0, VIEW_W, VIEW_H);
    foil.fillStyle = ctx.theme.colors.accent;
    for (const pipe of world.pipes) {
      const topH = pipe.gapY - tuning.gap / 2;
      const botY = pipe.gapY + tuning.gap / 2;
      foil.fillRect(pipe.x, 0, 34, Math.max(0, topH));
      foil.fillRect(pipe.x, botY, 34, Math.max(0, VIEW_H - botY));
    }
    foil.beginPath();
    foil.arc(world.x, world.y, world.r, 0, Math.PI * 2);
    foil.fillStyle = ctx.theme.colors.accentForeground;
    foil.strokeStyle = ctx.theme.colors.accent;
    foil.lineWidth = 2;
    foil.fill();
    foil.stroke();
  };

  const overlay = () => {
    timer.textContent = `${Math.ceil(world.timeLeft)}s · ${world.score}`;
    if (!world.alive) {
      live.textContent = String(world.score);
      claim.style.display = "";
    }
  };

  const finish = (score: number) => {
    if (finished) return;
    finished = true;
    paused = true;
    if (raf) cancelAnimationFrame(raf);
    const picked = hopperOutcome(ctx.config, score);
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
    while (acc >= STEP && world.alive) {
      stepWorld(world, STEP, tuning, nextGap);
      acc -= STEP;
    }
    paint();
    overlay();
    ctx.emit({ type: "progress", value: 1 - world.timeLeft / timeLimit });
    if (!world.alive) {
      ensureStart();
      finish(world.score);
      overlay();
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  const onFlap = () => {
    if (finished || !world.alive) return;
    ensureStart();
    flap(world, tuning);
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.code !== "Space") return;
    event.preventDefault();
    onFlap();
  };

  const onVis = () => {
    if (doc.visibilityState === "hidden") {
      paused = true;
      if (raf) cancelAnimationFrame(raf);
      return;
    }
    if (finished || ctx.prefersReducedMotion || !world.alive) return;
    paused = false;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  canvas.addEventListener("pointerdown", onFlap);
  doc.addEventListener("keydown", onKey);
  doc.addEventListener("visibilitychange", onVis);
  skip.addEventListener("click", () => {
    ensureStart();
    world.alive = false;
    finish(world.score);
  });
  claim.addEventListener("click", () => {
    ensureStart();
    finish(world.score);
  });

  overlay();
  paint();
  live.textContent = ctx.config.prompt || ctx.t("Tap to fly");
  if (ctx.prefersReducedMotion) {
    canvas.style.transition = `opacity ${FADE_MS}ms ease`;
    canvas.style.opacity = "0";
    claim.style.display = "";
    fadeTimer = window.setTimeout(() => {
      ensureStart();
      finish(0);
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
      canvas.removeEventListener("pointerdown", onFlap);
      doc.removeEventListener("keydown", onKey);
      doc.removeEventListener("visibilitychange", onVis);
      root.replaceChildren();
    },
    pause() {
      paused = true;
      if (raf) cancelAnimationFrame(raf);
    },
    resume() {
      if (finished || ctx.prefersReducedMotion || !world.alive) return;
      paused = false;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
  };
}

export function hopperOutcome(config: SkyHopperConfig, score: number) {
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

function buttonCss(ctx: GameContext<SkyHopperConfig>): string {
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
