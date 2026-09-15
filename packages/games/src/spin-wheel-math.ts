export function sliceArcDeg(count: number): number {
  return 360 / Math.max(1, count);
}

export function sliceCentreDeg(index: number, count: number): number {
  return (index + 0.5) * sliceArcDeg(count);
}

export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 3;
}

export function sliceIndexForKey(slices: Array<{ key: string }>, key: string): number {
  const index = slices.findIndex((slice) => slice.key === key);
  return index >= 0 ? index : 0;
}

/** Pointer sits at 0° (top) or 90° (right). Rotation is clockwise CSS degrees. */
export function targetRotationDeg(input: {
  sliceIndex: number;
  sliceCount: number;
  pointerPosition: "top" | "right";
  fullTurns?: number;
  jitterUnit?: number;
}): { rotation: number; centre: number; jitter: number } {
  const centre = sliceCentreDeg(input.sliceIndex, input.sliceCount);
  const arc = sliceArcDeg(input.sliceCount);
  const jitter = Math.max(-1, Math.min(1, input.jitterUnit ?? 0)) * 0.4 * arc;
  const pointer = input.pointerPosition === "right" ? 90 : 0;
  const fullTurns = input.fullTurns ?? 5;
  const rotation = 360 * fullTurns + (360 - centre) + pointer + jitter;
  return { rotation, centre, jitter };
}

export function jitterUnitFromSeed(seed: number): number {
  const u = ((seed >>> 0) * 1103515245 + 12345) >>> 0;
  return (u % 2000) / 1000 - 1;
}

function normalizeDeg(deg: number): number {
  let value = deg % 360;
  if (value > 180) value -= 360;
  if (value <= -180) value += 360;
  return value;
}

/** Place a slice label across the wedge, kept upright so it never reads upside-down. */
export function sliceLabelPose(
  index: number,
  count: number,
  cx = 50,
  cy = 50,
  radius = 30,
): { x: number; y: number; rotate: number } {
  const n = Math.max(1, count);
  const a0 = (index / n) * Math.PI * 2 - Math.PI / 2;
  const a1 = ((index + 1) / n) * Math.PI * 2 - Math.PI / 2;
  const mid = (a0 + a1) / 2;
  let rotate = normalizeDeg((mid * 180) / Math.PI + 90);
  if (rotate > 90) rotate -= 180;
  if (rotate < -90) rotate += 180;
  return {
    x: cx + Math.cos(mid) * radius,
    y: cy + Math.sin(mid) * radius,
    rotate,
  };
}
