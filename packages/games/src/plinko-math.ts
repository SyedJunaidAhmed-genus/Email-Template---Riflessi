/** Scripted Galton path: no physics. Resolve bucket, then L/R steps that land there. */

export function columnForBucket(rows: number, bucketCount: number, bucketIndex: number): number {
  const r = Math.max(1, Math.round(rows));
  const n = Math.max(1, Math.round(bucketCount));
  const b = Math.max(0, Math.min(n - 1, Math.round(bucketIndex)));
  if (n === 1) return 0;
  return Math.round((b / (n - 1)) * r);
}

export function bucketFromColumn(rows: number, bucketCount: number, column: number): number {
  const r = Math.max(1, Math.round(rows));
  const n = Math.max(1, Math.round(bucketCount));
  if (n === 1) return 0;
  return Math.max(0, Math.min(n - 1, Math.round((column / r) * (n - 1))));
}

export function scriptedSteps(
  rows: number,
  bucketCount: number,
  bucketIndex: number,
  seed?: number,
): Array<"L" | "R"> {
  const r = Math.max(1, Math.round(rows));
  const rights = columnForBucket(r, bucketCount, bucketIndex);
  const steps: Array<"L" | "R"> = [];
  for (let i = 0; i < r; i += 1) steps.push(i < rights ? "R" : "L");
  return seededShuffle(steps, seed);
}

function seededShuffle<T>(items: T[], seed?: number): T[] {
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
