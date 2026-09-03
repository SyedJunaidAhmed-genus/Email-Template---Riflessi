import type { ConfigField } from "@email-popup/schema";
import { mountSlingshotSmash } from "./slingshot-smash-mount.ts";
import type { GameModule } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type SlingshotSmashConfig = {
  shots: number;
  layout: "tower" | "pyramid" | "wall";
  mode: "alwaysWin" | "scoreTiers";
  tiers: OutcomeRow[];
  fallbackRewardId?: string;
  prompt: string;
  showSkipButton: boolean;
  seed?: number;
};

export const slingshotSmash: GameModule<SlingshotSmashConfig> = {
  id: "slingshot_smash",
  version: 1,
  meta: {
    name: "Slingshot Smash",
    description: "Drag back and release to topple themed blocks.",
    category: "skill",
    thumbnail: "slingshot_smash.svg",
    recommendedHeightPx: 520,
    supportsTiers: true,
  },
  configSchema: [
    { key: "shots", type: "number", label: "Shots", min: 1, max: 5, step: 1 },
    {
      key: "layout",
      type: "select",
      label: "Layout",
      options: [
        { value: "tower", label: "Tower" },
        { value: "pyramid", label: "Pyramid" },
        { value: "wall", label: "Wall" },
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
    { key: "fallbackRewardId", type: "reward", label: "Fallback reward" },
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
    shots: 3,
    layout: "tower",
    mode: "alwaysWin",
    tiers: [{ key: "gold", label: "Gold", weight: 0, minScore: 3 }],
    prompt: "Drag back and release",
    showSkipButton: true,
  },
  validate(config) {
    const errors: string[] = [];
    if (config.shots < 1 || config.shots > 5) errors.push("Shots must be 1–5.");
    if (config.layout !== "tower" && config.layout !== "pyramid" && config.layout !== "wall") {
      errors.push("Layout must be tower, pyramid, or wall.");
    }
    if (config.mode !== "alwaysWin" && config.mode !== "scoreTiers") {
      errors.push("Mode must be always win or score tiers.");
    }
    if (config.mode === "scoreTiers" && !config.fallbackRewardId) {
      errors.push("Score tiers need a fallback reward.");
    }
    if (config.showSkipButton === false) errors.push("Skip and claim cannot be turned off.");
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount: mountSlingshotSmash,
};

export default slingshotSmash;
