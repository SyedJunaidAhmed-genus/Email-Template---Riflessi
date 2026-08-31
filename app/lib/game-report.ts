export const GAME_REPORT_MIN_IMPRESSIONS = 300;
export const DURATION_BUCKET_MS = 2000;
export const DURATION_BUCKET_COUNT = 16;

export type DeviceGrain = "all" | "mobile" | "desktop" | "tablet";
export type VisitorGrain = "all" | "new" | "returning";

export type GameFactRow = {
  gameId: string;
  gameName: string;
  impressions: number;
  gameStarts: number;
  gameCompletes: number;
  submits: number;
  emails: number;
  attributedRevenue: number;
  durationBuckets: number[];
};

export type GameReportRow = {
  gameId: string;
  gameName: string;
  impressions: number;
  startRate: number;
  completionRate: number;
  submitRate: number;
  emailRate: number;
  revenuePerImpression: number | null;
  medianCompleteMs: number | null;
};

export function durationBucket(durationMs: number | null | undefined): number | null {
  if (durationMs == null || !Number.isFinite(durationMs) || durationMs < 0) return null;
  return Math.min(DURATION_BUCKET_COUNT - 1, Math.floor(durationMs / DURATION_BUCKET_MS));
}

export function medianFromBuckets(counts: number[]): number | null {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return null;
  const halfway = total / 2;
  let seen = 0;
  for (let i = 0; i < counts.length; i += 1) {
    seen += counts[i] ?? 0;
    if (seen >= halfway) return (i + 0.5) * DURATION_BUCKET_MS;
  }
  return (counts.length - 0.5) * DURATION_BUCKET_MS;
}

export function rate(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return numerator / denominator;
}

export function toReportRow(row: GameFactRow): GameReportRow {
  return {
    gameId: row.gameId,
    gameName: row.gameName,
    impressions: row.impressions,
    startRate: rate(row.gameStarts, row.impressions),
    completionRate: rate(row.gameCompletes, row.gameStarts),
    submitRate: rate(row.submits, row.impressions),
    emailRate: rate(row.emails, row.impressions),
    revenuePerImpression: row.impressions ? row.attributedRevenue / row.impressions : null,
    medianCompleteMs: medianFromBuckets(row.durationBuckets),
  };
}

export function mergeGameFacts(rows: GameFactRow[]): GameFactRow[] {
  const byId = new Map<string, GameFactRow>();
  for (const row of rows) {
    const current = byId.get(row.gameId);
    if (!current) {
      byId.set(row.gameId, {
        ...row,
        durationBuckets: [...row.durationBuckets],
      });
      continue;
    }
    current.impressions += row.impressions;
    current.gameStarts += row.gameStarts;
    current.gameCompletes += row.gameCompletes;
    current.submits += row.submits;
    current.emails += row.emails;
    current.attributedRevenue += row.attributedRevenue;
    current.durationBuckets = current.durationBuckets.map(
      (count, i) => count + (row.durationBuckets[i] ?? 0),
    );
  }
  return [...byId.values()].sort((a, b) => b.impressions - a.impressions);
}

function relativeLift(winnerRate: number, loserRate: number): number | null {
  if (loserRate === 0) return winnerRate === 0 ? 0 : null;
  return (winnerRate - loserRate) / loserRate;
}

function pairLine(
  deviceLabel: string,
  visitorLabel: string,
  rows: GameFactRow[],
): string | null {
  const ready = mergeGameFacts(rows).filter((row) => row.impressions >= GAME_REPORT_MIN_IMPRESSIONS);
  if (ready.length < 2) return null;
  const a = toReportRow(ready[0]!);
  const b = toReportRow(ready[1]!);
  const lift = relativeLift(a.submitRate, b.submitRate);
  if (lift === null) {
    return `On ${deviceLabel}, ${a.gameName} converts better than ${b.gameName} for ${visitorLabel}.`;
  }
  if (Math.round(a.submitRate * 1000) === Math.round(b.submitRate * 1000)) {
    return `On ${deviceLabel} they are within noise.`;
  }
  const winner = lift > 0 ? a : b;
  const loser = lift > 0 ? b : a;
  const pct = Math.abs(lift) * 100;
  return `On ${deviceLabel}, ${winner.gameName} converts ${pct.toFixed(0)}% better than ${loser.gameName} for ${visitorLabel}.`;
}

export function impressionsNeeded(rows: GameFactRow[]): number {
  const ranked = mergeGameFacts(rows).map((row) => row.impressions);
  const second = ranked[1] ?? 0;
  return Math.max(0, GAME_REPORT_MIN_IMPRESSIONS - second);
}

export function gameReportConclusion(input: {
  mobileNew: GameFactRow[];
  desktopNew: GameFactRow[];
}): string {
  const mobile = pairLine("mobile", "new visitors", input.mobileNew);
  const desktop = pairLine("desktop", "new visitors", input.desktopNew);
  const parts = [mobile, desktop].filter((line): line is string => Boolean(line));
  if (parts.length) return parts.join(" ");
  const needed = [input.mobileNew, input.desktopNew]
    .filter((rows) => rows.length > 0)
    .map(impressionsNeeded);
  const n = needed.length ? Math.min(...needed) : GAME_REPORT_MIN_IMPRESSIONS;
  return `Not enough data yet — needs about ${n} more impressions.`;
}

export function gameReportCsv(rows: GameReportRow[]): string {
  const header = [
    "Game",
    "Impressions",
    "Game start rate",
    "Completion rate",
    "Submit rate",
    "Email rate",
    "Revenue per impression",
    "Median time to complete (ms)",
  ];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.gameName),
        row.impressions,
        row.startRate,
        row.completionRate,
        row.submitRate,
        row.emailRate,
        row.revenuePerImpression ?? "",
        row.medianCompleteMs ?? "",
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function parseDeviceGrain(value: string | null): DeviceGrain {
  if (value === "mobile" || value === "desktop" || value === "tablet") return value;
  return "all";
}

export function parseVisitorGrain(value: string | null): VisitorGrain {
  if (value === "new" || value === "returning") return value;
  return "all";
}
