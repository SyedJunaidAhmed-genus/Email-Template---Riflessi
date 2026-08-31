export const SLING_LAYOUTS = ["tower", "pyramid", "wall"] as const;
export type SlingLayout = (typeof SLING_LAYOUTS)[number];

export type SmashBlock = {
  x: number;
  y: number;
  w: number;
  h: number;
  fallen: boolean;
  tilt: number;
};

const BW = 36;
const BH = 28;
export const GROUND_Y = 430;
export const SLING = { x: 72, y: 390 };

export function makeLayout(kind: string): SmashBlock[] {
  const layout: SlingLayout = SLING_LAYOUTS.includes(kind as SlingLayout) ? (kind as SlingLayout) : "tower";
  const baseX = 220;
  const stack = (cols: number[], ox: number) => {
    const out: SmashBlock[] = [];
    cols.forEach((count, col) => {
      for (let i = 0; i < count; i += 1) {
        out.push({
          x: ox + col * (BW + 4),
          y: GROUND_Y - (i + 1) * BH,
          w: BW,
          h: BH,
          fallen: false,
          tilt: 0,
        });
      }
    });
    return out;
  };
  if (layout === "pyramid") return stack([3, 2, 1], baseX);
  if (layout === "wall") return stack([3, 3], baseX);
  return stack([4], baseX + 20);
}

export function toppledCount(blocks: SmashBlock[]): number {
  return blocks.filter((block) => block.fallen).length;
}

export function circleHitsBlock(cx: number, cy: number, r: number, block: SmashBlock): boolean {
  if (block.fallen) return false;
  const nx = Math.max(block.x, Math.min(cx, block.x + block.w));
  const ny = Math.max(block.y, Math.min(cy, block.y + block.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

export function restsOn(upper: SmashBlock, lower: SmashBlock): boolean {
  if (upper.fallen) return false;
  const touch = Math.abs(upper.y + upper.h - lower.y) < 6;
  const overlap = Math.min(upper.x + upper.w, lower.x + lower.w) - Math.max(upper.x, lower.x);
  return touch && overlap > 8;
}

export function toppleFrom(blocks: SmashBlock[], index: number): void {
  const queue = [index];
  while (queue.length) {
    const i = queue.pop()!;
    const hit = blocks[i];
    if (!hit || hit.fallen) continue;
    blocks.forEach((other, j) => {
      if (j !== i && restsOn(other, hit)) queue.push(j);
    });
    hit.fallen = true;
    hit.tilt = 0.55;
    hit.x += 10;
    hit.y += 14;
  }
}

export type Shot = { x: number; y: number; vx: number; vy: number; live: boolean };

export function launchFromPull(pullX: number, pullY: number): Shot {
  const dx = SLING.x - pullX;
  const dy = SLING.y - pullY;
  return { x: SLING.x, y: SLING.y, vx: dx * 7, vy: dy * 7, live: true };
}

export function stepShot(shot: Shot, dt: number, w: number, h: number): void {
  if (!shot.live) return;
  const clamped = Math.min(0.05, Math.max(0, dt));
  shot.vy += 980 * clamped;
  shot.x += shot.vx * clamped;
  shot.y += shot.vy * clamped;
  if (shot.y > GROUND_Y + 20 || shot.x < -20 || shot.x > w + 20 || shot.y < -40 || shot.y > h + 20) {
    shot.live = false;
  }
}
