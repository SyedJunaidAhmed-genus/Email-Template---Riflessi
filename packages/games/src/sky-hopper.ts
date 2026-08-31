import type { ConfigField } from "@email-popup/schema";
import { mountSkyHopper } from "./sky-hopper-mount.ts";
import type { GameModule } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type SkyHopperConfig = {
  timeLimitSeconds: number;
  difficulty: "easy" | "normal";
  mode: "alwaysWin" | "scoreTiers";
  tiers: OutcomeRow[];
  fallbackRewardId?: string;
  prompt: string;
  showSkipButton: boolean;
  seed?: number;
};

export const skyHopper: GameModule<SkyHopperConfig> = {
  id: "sky_hopper",
  version: 1,
  meta: {
    name: "Sky Hopper",
    description: "Tap to fly through gaps. Geometric, themed, no characters.",
    category: "skill",
    thumbnail: "sky_hopper.svg",
    recommendedHeightPx: 520,
    supportsTiers: true,
  },
  configSchema: [
    { key: "timeLimitSeconds", type: "number", label: "Time limit", min: 5, max: 30, step: 1, suffix: "s" },
    {
      key: "difficulty",
      type: "select",
      label: "Difficulty",
      options: [
        { value: "easy", label: "Easy" },
        { value: "normal", label: "Normal" },
      ],
    },
    {
      key: "mode",
      type: "select",
      label: "Outcome",
      options: [
        { value: "alwaysWin", label: "Always win" },
        { value: "scoreTiers", label: "Score tiers" },
      ],
    },
    { key: "tiers", type: "outcome_list", label: "Score tiers", minItems: 0, maxItems: 6, valueMode: "minScore" },
    {
      key: "fallbackRewardId",
      type: "reward",
      label: "Fallback reward",
    },
    { key: "prompt", type: "text", label: "Prompt", maxLength: 80 },
    {
      key: "showSkipButton",
      type: "toggle",
      label: "Skip and claim",
      help: "Always on. Visitors who cannot play still get a reward.",
      locked: true,
    },
  ],
  defaultConfig: {
    timeLimitSeconds: 20,
    difficulty: "easy",
    mode: "alwaysWin",
    tiers: [{ key: "gold", label: "Gold", weight: 0, minScore: 3 }],
    prompt: "Tap to fly",
    showSkipButton: true,
  },
  validate(config) {
    const errors: string[] = [];
    if (config.timeLimitSeconds < 5 || config.timeLimitSeconds > 30) {
      errors.push("Time limit must be 5–30 seconds.");
    }
    if (config.difficulty !== "easy" && config.difficulty !== "normal") {
      errors.push("Difficulty must be easy or normal.");
    }
    if (config.mode !== "alwaysWin" && config.mode !== "scoreTiers") {
      errors.push("Mode must be always win or score tiers.");
    }
    if (config.mode === "scoreTiers" && !config.fallbackRewardId) {
      errors.push("Score tiers need a fallback reward.");
    }
    if (config.showSkipButton === false) {
      errors.push("Skip and claim cannot be turned off.");
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount: mountSkyHopper,
};

export default skyHopper;
