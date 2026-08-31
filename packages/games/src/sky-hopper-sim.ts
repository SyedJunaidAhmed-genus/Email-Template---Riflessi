export type Difficulty = "easy" | "normal";

export type HopperTuning = {
  gap: number;
  gravity: number;
  impulse: number;
  scroll: number;
};

export const HOPPER_TUNING: Record<Difficulty, HopperTuning> = {
  easy: { gap: 190, gravity: 1500, impulse: -420, scroll: 140 },
  normal: { gap: 155, gravity: 1800, impulse: -460, scroll: 190 },
};

export type Pipe = { x: number; gapY: number; scored: boolean };

export type HopperWorld = {
  w: number;
  h: number;
  x: number;
  y: number;
  vy: number;
  r: number;
  pipes: Pipe[];
  spawnAt: number;
  score: number;
  alive: boolean;
  timeLeft: number;
};

export function createWorld(input: {
  w: number;
  h: number;
  timeLimitSeconds: number;
}): HopperWorld {
  return {
    w: input.w,
    h: input.h,
    x: input.w * 0.28,
    y: input.h * 0.45,
    vy: 0,
    r: 14,
    pipes: [],
    spawnAt: input.w + 24,
    score: 0,
    alive: true,
    timeLeft: input.timeLimitSeconds,
  };
}

export function flap(world: HopperWorld, tuning: HopperTuning): void {
  if (!world.alive) return;
  world.vy = tuning.impulse;
}

export function stepWorld(
  world: HopperWorld,
  dt: number,
  tuning: HopperTuning,
  nextGapY: () => number,
): void {
  if (!world.alive) return;
  const clamped = Math.min(0.05, Math.max(0, dt));
  world.timeLeft -= clamped;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.alive = false;
    return;
  }
  world.vy += tuning.gravity * clamped;
  world.y += world.vy * clamped;
  if (world.y - world.r <= 0 || world.y + world.r >= world.h) {
    world.alive = false;
    return;
  }

  const spacing = 168;
  world.spawnAt -= tuning.scroll * clamped;
  while (world.spawnAt < world.w + 40) {
    const margin = tuning.gap / 2 + 16;
    const raw = nextGapY();
    const gapY = Math.min(world.h - margin, Math.max(margin, raw));
    world.pipes.push({ x: world.spawnAt, gapY, scored: false });
    world.spawnAt += spacing;
  }

  const pipeW = 34;
  for (const pipe of world.pipes) {
    pipe.x -= tuning.scroll * clamped;
    if (!pipe.scored && pipe.x + pipeW < world.x - world.r) {
      pipe.scored = true;
      world.score += 1;
    }
    const topH = pipe.gapY - tuning.gap / 2;
    const botY = pipe.gapY + tuning.gap / 2;
    if (circleHitsRect(world.x, world.y, world.r, pipe.x, 0, pipeW, topH)) world.alive = false;
    if (circleHitsRect(world.x, world.y, world.r, pipe.x, botY, pipeW, world.h - botY)) {
      world.alive = false;
    }
  }
  world.pipes = world.pipes.filter((pipe) => pipe.x + pipeW > -8);
}

export function circleHitsRect(
  cx: number,
  cy: number,
  r: number,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  if (w <= 0 || h <= 0) return false;
  const nx = Math.max(x, Math.min(cx, x + w));
  const ny = Math.max(y, Math.min(cy, y + h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

export function gapRng(seed?: number): () => number {
  let a = (seed ?? 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    return 80 + (a % 240);
  };
}
