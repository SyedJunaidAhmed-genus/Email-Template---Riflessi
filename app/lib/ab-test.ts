export const AB_MIN_SAMPLE = 1000;
export const AB_WIN_PROBABILITY = 0.95;
export const AB_INCONCLUSIVE_DAYS = 14;
export const AB_DRAWS = 50_000;
export const AB_CACHE_MS = 5 * 60 * 1000;

export const INCONCLUSIVE_COPY =
  "These two performed about the same. Either is fine — pick the one you prefer.";

export type AbOutcome = "ongoing" | "winner" | "inconclusive" | "stopped";

export type AbArm = {
  id: string;
  impressions: number;
  submits: number;
};

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Marsaglia–Tsang gamma for shape > 0. */
export function sampleGamma(shape: number, rng: () => number): number {
  if (shape < 1) {
    return sampleGamma(shape + 1, rng) * Math.pow(rng(), 1 / Math.max(shape, 1e-9));
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      x = gaussian(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function sampleBeta(alpha: number, beta: number, rng: () => number): number {
  const x = sampleGamma(Math.max(alpha, 1e-6), rng);
  const y = sampleGamma(Math.max(beta, 1e-6), rng);
  const sum = x + y;
  return sum > 0 ? x / sum : 0.5;
}

export function probabilityToWin(
  arms: AbArm[],
  draws = AB_DRAWS,
  rng: () => number = Math.random,
): Array<{ id: string; probability: number }> {
  if (!arms.length) return [];
  const wins = arms.map(() => 0);
  for (let i = 0; i < draws; i += 1) {
    let best = 0;
    let bestVal = -1;
    for (let j = 0; j < arms.length; j += 1) {
      const arm = arms[j]!;
      const alpha = 1 + Math.max(0, arm.submits);
      const beta = 1 + Math.max(0, arm.impressions - arm.submits);
      const sample = sampleBeta(alpha, beta, rng);
      if (sample > bestVal) {
        bestVal = sample;
        best = j;
      }
    }
    wins[best] += 1;
  }
  return arms.map((arm, i) => ({ id: arm.id, probability: wins[i]! / draws }));
}

export function displayedOutcome(input: {
  stored: AbOutcome;
  startedAt: string;
  now?: Date;
  minSample?: number;
  arms: AbArm[];
  probabilities: Array<{ id: string; probability: number }>;
}): AbOutcome {
  if (input.stored === "winner" || input.stored === "stopped") return input.stored;
  const minSample = input.minSample ?? AB_MIN_SAMPLE;
  if (input.arms.some((arm) => arm.impressions < minSample)) return "ongoing";
  const best = Math.max(0, ...input.probabilities.map((row) => row.probability));
  if (best >= AB_WIN_PROBABILITY) return "winner";
  const started = Date.parse(input.startedAt);
  const now = input.now ?? new Date();
  if (Number.isFinite(started) && now.getTime() - started >= AB_INCONCLUSIVE_DAYS * 86400000) {
    return "inconclusive";
  }
  return "ongoing";
}

export function equalTrafficWeights(count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(100 / count);
  const weights = Array.from({ length: count }, () => base);
  weights[0] = 100 - base * (count - 1);
  return weights;
}

export function nextVariantLetter(existingNames: string[]): string {
  const used = new Set(existingNames.map((name) => name.trim().toUpperCase()));
  for (let i = 0; i < 26; i += 1) {
    const letter = String.fromCharCode(65 + i);
    const label = `Variant ${letter}`;
    if (!used.has(label.toUpperCase())) return letter;
  }
  return String(existingNames.length + 1);
}
