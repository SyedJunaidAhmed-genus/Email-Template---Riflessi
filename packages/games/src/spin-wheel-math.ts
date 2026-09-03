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
