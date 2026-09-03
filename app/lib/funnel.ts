import type { PopupDocument, StepType } from "@email-popup/schema";

export type FunnelStepMeta = {
  id: string;
  type: StepType;
  name: string;
};

export type StepFactCounts = {
  views: number;
  advances: number;
};

export type FunnelHop = {
  key: string;
  label: string;
  count: number;
  rate: number;
  rateOf: "impressions" | "previous" | "starts";
  dropOff: number | null;
};

export function funnelStepsFromDocument(document: PopupDocument): FunnelStepMeta[] {
  return document.steps
    .filter((step) => step.type !== "floating_button")
    .map((step) => ({
      id: step.id,
      type: step.type,
      name: step.name,
    }));
}

export function parseFunnelSteps(raw: unknown): FunnelStepMeta[] {
  if (!Array.isArray(raw)) return [];
  const steps: FunnelStepMeta[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const id = String((row as { id?: unknown }).id || "");
    const type = String((row as { type?: unknown }).type || "") as StepType;
    const name = String((row as { name?: unknown }).name || id);
    if (!id || !type) continue;
    steps.push({ id, type, name });
  }
  return steps;
}

function hop(
  key: string,
  label: string,
  count: number,
  previous: number,
  rateOf: FunnelHop["rateOf"],
): FunnelHop {
  const base = rateOf === "impressions" ? previous || count : previous;
  const rate = base ? count / base : 0;
  const dropOff = base > 0 && count < base ? 1 - count / base : 0;
  return {
    key,
    label,
    count,
    rate: rateOf === "impressions" && !previous ? 1 : rate,
    rateOf,
    dropOff: dropOff > 0 ? dropOff : 0,
  };
}

export function buildFunnel(input: {
  impressions: number;
  gameStarts: number;
  gameCompletes: number;
  steps: FunnelStepMeta[];
  stepFacts: Record<string, StepFactCounts>;
}): FunnelHop[] {
  const hops: FunnelHop[] = [];
  hops.push({
    key: "impression",
    label: "Impression",
    count: input.impressions,
    rate: 1,
    rateOf: "impressions",
    dropOff: 0,
  });
  let previous = input.impressions;
  const hasGame = input.steps.some((step) => step.type === "game");
  if (hasGame) {
    const start = hop("game_start", "Game start", input.gameStarts, previous, "previous");
    hops.push(start);
    const complete = hop(
      "game_complete",
      "Game complete",
      input.gameCompletes,
      input.gameStarts,
      "starts",
    );
    hops.push(complete);
    previous = input.gameCompletes;
  }

  for (const step of input.steps) {
    if (step.type === "game") continue;
    const facts = input.stepFacts[step.id] ?? { views: 0, advances: 0 };
    if (step.type === "capture_email") {
      const view = hop(`${step.id}:view`, "Email step", facts.views, previous, "previous");
      hops.push(view);
      const submit = hop(`${step.id}:submit`, "Email submit", facts.advances, facts.views, "previous");
      hops.push(submit);
      previous = facts.advances;
      continue;
    }
    if (step.type === "capture_phone") {
      const view = hop(`${step.id}:view`, "Phone step", facts.views, previous, "previous");
      hops.push(view);
      const submit = hop(`${step.id}:submit`, "Phone submit", facts.advances, facts.views, "previous");
      hops.push(submit);
      previous = facts.advances;
      continue;
    }
    if (step.type === "reward") {
      hops.push(hop(`${step.id}:view`, "Reward shown", facts.views, previous, "previous"));
      previous = facts.views;
      continue;
    }
    hops.push(hop(`${step.id}:view`, step.name, facts.views, previous, "previous"));
    previous = facts.views;
  }
  return hops;
}

export function largestDrop(hops: FunnelHop[]): FunnelHop | null {
  let best: FunnelHop | null = null;
  for (const hopRow of hops) {
    if (hopRow.dropOff == null || hopRow.dropOff <= 0) continue;
    if (!best || (hopRow.dropOff ?? 0) > (best.dropOff ?? 0)) best = hopRow;
  }
  return best;
}

export function funnelCsv(hops: FunnelHop[]): string {
  const lines = ["Hop,Count,Rate,Rate of,Drop-off"];
  for (const hopRow of hops) {
    lines.push(
      [csvCell(hopRow.label), hopRow.count, hopRow.rate, hopRow.rateOf, hopRow.dropOff ?? ""].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
