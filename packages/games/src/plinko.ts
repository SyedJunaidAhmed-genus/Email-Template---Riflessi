import type { ConfigField } from "@email-popup/schema";
import { mountPlinko } from "./plinko-mount.ts";
import type { GameModule } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type PlinkoConfig = {
  rows: number;
  buckets: OutcomeRow[];
  dropDurationMs: number;
  pegStyle: "circle" | "diamond";
  prompt: string;
  seed?: number;
};

export const plinko: GameModule<PlinkoConfig> = {
  id: "plinko",
  version: 1,
  meta: {
    name: "Plinko Drop",
    description: "Drop a ball through pegs to a prize bucket.",
    category: "reveal",
    thumbnail: "plinko.svg",
    recommendedHeightPx: 360,
    supportsTiers: false,
  },
  configSchema: [
    { key: "rows", type: "number", label: "Rows", min: 6, max: 12, step: 1 },
    { key: "buckets", type: "outcome_list", label: "Buckets", minItems: 3, maxItems: 7 },
    {
      key: "dropDurationMs",
      type: "number",
      label: "Drop duration",
      min: 1500,
      max: 8000,
      step: 100,
      suffix: "ms",
    },
    {
      key: "pegStyle",
      type: "select",
      label: "Pegs",
      options: [
        { value: "circle", label: "Circle" },
        { value: "diamond", label: "Diamond" },
      ],
    },
    { key: "prompt", type: "text", label: "Prompt", maxLength: 80 },
  ],
  defaultConfig: {
    rows: 9,
    buckets: [
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "s2", label: "Free shipping", weight: 0 },
      { key: "s3", label: "5% OFF", weight: 0 },
      { key: "s4", label: "15% OFF", weight: 0 },
      { key: "s5", label: "Mystery gift", weight: 0 },
    ],
    dropDurationMs: 4000,
    pegStyle: "circle",
    prompt: "Tap to drop",
  },
  validate(config) {
    const errors: string[] = [];
    if (config.rows < 6 || config.rows > 12) errors.push("Rows must be 6–12.");
    if (!Array.isArray(config.buckets) || config.buckets.length < 3 || config.buckets.length > 7) {
      errors.push("Buckets must be 3–7.");
    }
    if (config.dropDurationMs < 1500 || config.dropDurationMs > 8000) {
      errors.push("Drop duration must be 1500–8000 ms.");
    }
    if (config.pegStyle !== "circle" && config.pegStyle !== "diamond") {
      errors.push("Pegs must be circle or diamond.");
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount: mountPlinko,
};

export default plinko;
