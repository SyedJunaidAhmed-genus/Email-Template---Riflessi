/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  GAME_REPORT_MIN_IMPRESSIONS,
  durationBucket,
  gameReportConclusion,
  gameReportCsv,
  impressionsNeeded,
  medianFromBuckets,
  mergeGameFacts,
  toReportRow,
} from "./game-report.ts";

function fact(
  gameId: string,
  gameName: string,
  impressions: number,
  submits: number,
  extra: Partial<{
    gameStarts: number;
    gameCompletes: number;
    emails: number;
    attributedRevenue: number;
    durationBuckets: number[];
  }> = {},
) {
  return {
    gameId,
    gameName,
    impressions,
    gameStarts: extra.gameStarts ?? impressions,
    gameCompletes: extra.gameCompletes ?? impressions,
    submits,
    emails: extra.emails ?? submits,
    attributedRevenue: extra.attributedRevenue ?? 0,
    durationBuckets: extra.durationBuckets ?? Array(16).fill(0),
  };
}

test("duration buckets are 2s wide and cover skill games up to 32s", () => {
  assert.equal(durationBucket(0), 0);
  assert.equal(durationBucket(1999), 0);
  assert.equal(durationBucket(2000), 1);
  assert.equal(durationBucket(1400), 0);
  assert.equal(durationBucket(25000), 12);
  assert.equal(durationBucket(40000), 15);
  assert.equal(durationBucket(-1), null);
});

test("median is read from duration buckets, not from raw events", () => {
  const counts = [0, 0, 4, 4, 0, 0, 0, 0, 0, 0];
  assert.equal(medianFromBuckets(counts), 5000);
  assert.equal(medianFromBuckets([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), null);
});

test("report rates match the SPEC 15.4 column formulas", () => {
  const row = toReportRow(
    fact("scratch_card", "Scratch Card", 1000, 200, {
      gameStarts: 800,
      gameCompletes: 700,
      emails: 180,
      attributedRevenue: 500,
    }),
  );
  assert.equal(row.startRate, 0.8);
  assert.equal(row.completionRate, 0.875);
  assert.equal(row.submitRate, 0.2);
  assert.equal(row.emailRate, 0.18);
  assert.equal(row.revenuePerImpression, 0.5);
});

test("conclusion waits for 300 impressions on both games", () => {
  const weak = [
    fact("scratch_card", "Scratch Card", 400, 80),
    fact("spin_wheel", "Spin the Wheel", 100, 10),
  ];
  assert.equal(impressionsNeeded(weak), GAME_REPORT_MIN_IMPRESSIONS - 100);
  assert.match(
    gameReportConclusion({ mobileNew: weak, desktopNew: [] }),
    /Not enough data yet — needs about 200 more impressions/,
  );
});

test("conclusion names the convert winner on mobile and noise on desktop", () => {
  const mobile = [
    fact("scratch_card", "Scratch Card", 1000, 230),
    fact("spin_wheel", "Spin the Wheel", 1000, 187),
  ];
  const desktop = [
    fact("scratch_card", "Scratch Card", 800, 80),
    fact("spin_wheel", "Spin the Wheel", 800, 80),
  ];
  const line = gameReportConclusion({ mobileNew: mobile, desktopNew: desktop });
  assert.match(
    line,
    /On mobile, Scratch Card converts 23% better than Spin the Wheel for new visitors/,
  );
  assert.match(line, /On desktop they are within noise/);
});

test("CSV exports the spec columns", () => {
  const csv = gameReportCsv([
    toReportRow(fact("scratch_card", "Scratch Card", 10, 2)),
  ]);
  assert.match(
    csv,
    /Game,Impressions,Game start rate,Completion rate,Submit rate,Email rate,Revenue per impression,Median time to complete \(ms\)/,
  );
  assert.match(csv, /Scratch Card,10,/);
});

test("the game report route reads daily_game_facts and primary_game_id, not documents or orders", () => {
  const route = readFileSync(new URL("../routes/app.reports.games.tsx", import.meta.url), "utf8");
  assert.match(route, /loadGameFacts/);
  assert.match(route, /primaryGameId/);
  assert.doesNotMatch(route, /attributed_orders/);
  assert.doesNotMatch(route, /subscribers/);
  assert.doesNotMatch(route, /moneyFacts/);
  assert.match(route, /toReportRow\(row\)/);
  const track = readFileSync(new URL("../routes/apps.proxy.track.tsx", import.meta.url), "utf8");
  const attribution = readFileSync(new URL("./attribution.server.ts", import.meta.url), "utf8");
  assert.match(track, /durationBucket/);
  assert.match(attribution, /bumpSliceFacts/);
});

test("facts for the same game merge without parsing documents", () => {
  const merged = mergeGameFacts([
    fact("scratch_card", "Scratch Card", 10, 1),
    fact("scratch_card", "Scratch Card", 20, 3),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.impressions, 30);
  assert.equal(merged[0]?.submits, 4);
});
