import type { ConfigField } from "@email-popup/schema";
import { mountScratchCard } from "./scratch-card-mount.ts";
import type { GameModule } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type ScratchCardConfig = {
  outcomes: OutcomeRow[];
  coverImage?: string;
  revealText: string;
  scratchRadius: number;
  autoRevealAtPercent: number;
  hintAnimation: boolean;
  seed?: number;
};

export const scratchCard: GameModule<ScratchCardConfig> = {
  id: "scratch_card",
  version: 1,
  meta: {
    name: "Scratch Card",
    description: "Scratch the foil to reveal a discount.",
    category: "reveal",
    thumbnail: "scratch_card.svg",
    recommendedHeightPx: 280,
    supportsTiers: false,
  },
  configSchema: [
    { key: "outcomes", type: "outcome_list", label: "Outcomes", minItems: 1, maxItems: 12 },
    { key: "coverImage", type: "image", label: "Cover image" },
    { key: "revealText", type: "text", label: "Reveal text", maxLength: 80 },
    { key: "scratchRadius", type: "number", label: "Scratch radius", min: 8, max: 48, step: 1, suffix: "px" },
    {
      key: "autoRevealAtPercent",
      type: "number",
      label: "Auto-reveal at",
      min: 20,
      max: 90,
      step: 1,
      suffix: "%",
    },
    { key: "hintAnimation", type: "toggle", label: "Hint animation" },
  ],
  defaultConfig: {
    outcomes: [
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "s2", label: "Free shipping", weight: 0 },
      { key: "s3", label: "5% OFF", weight: 0 },
    ],
    revealText: "",
    scratchRadius: 22,
    autoRevealAtPercent: 55,
    hintAnimation: true,
  },
  validate(config) {
    const errors: string[] = [];
    if (!Array.isArray(config.outcomes) || config.outcomes.length < 1) {
      errors.push("Add at least one outcome.");
    }
    if (config.scratchRadius < 8 || config.scratchRadius > 48) {
      errors.push("Scratch radius must be 8–48 px.");
    }
    if (config.autoRevealAtPercent < 20 || config.autoRevealAtPercent > 90) {
      errors.push("Auto-reveal must be 20–90%.");
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount: mountScratchCard,
};

export default scratchCard;
