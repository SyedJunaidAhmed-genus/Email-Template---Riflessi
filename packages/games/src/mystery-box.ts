import type { ConfigField } from "@email-popup/schema";
import { mountCardReveal, type RevealAnimation } from "./card-reveal.ts";
import type { GameModule } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type MysteryBoxConfig = {
  boxCount: number;
  boxImage?: string;
  outcomes: OutcomeRow[];
  randomizeOutcomeOrder: boolean;
  prompt: string;
  revealAnimation: RevealAnimation;
  seed?: number;
};

export const mysteryBox: GameModule<MysteryBoxConfig> = {
  id: "mystery_box",
  version: 1,
  meta: {
    name: "Mystery Box",
    description: "Pick a box to reveal a discount.",
    category: "choice",
    thumbnail: "mystery_box.svg",
    recommendedHeightPx: 220,
    supportsTiers: false,
  },
  configSchema: [
    { key: "boxCount", type: "number", label: "Boxes", min: 2, max: 6, step: 1 },
    { key: "boxImage", type: "image", label: "Box image" },
    { key: "outcomes", type: "outcome_list", label: "Outcomes", minItems: 1, maxItems: 12 },
    { key: "randomizeOutcomeOrder", type: "toggle", label: "Shuffle what the other boxes show" },
    { key: "prompt", type: "text", label: "Prompt", maxLength: 80 },
    {
      key: "revealAnimation",
      type: "select",
      label: "Reveal",
      options: [
        { value: "flip", label: "Flip" },
        { value: "lift", label: "Lift" },
        { value: "shake-then-open", label: "Shake then open" },
      ],
    },
  ],
  defaultConfig: {
    boxCount: 3,
    outcomes: [
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "s2", label: "Free shipping", weight: 0 },
      { key: "s3", label: "5% OFF", weight: 0 },
    ],
    randomizeOutcomeOrder: true,
    prompt: "Pick one to reveal your discount",
    revealAnimation: "flip",
  },
  validate(config) {
    const errors: string[] = [];
    if (config.boxCount < 2 || config.boxCount > 6) errors.push("Boxes must be 2–6.");
    if (!Array.isArray(config.outcomes) || config.outcomes.length < 1) {
      errors.push("Add at least one outcome.");
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount(ctx) {
    const count = Math.min(6, Math.max(2, Math.round(ctx.config.boxCount || 3)));
    return mountCardReveal({
      root: ctx.root,
      theme: ctx.theme,
      prefersReducedMotion: ctx.prefersReducedMotion,
      emit: ctx.emit,
      options: {
        count,
        columns: ctx.isMobile && count > 3 ? 2 : count,
        backImage: ctx.config.boxImage,
        outcomes: ctx.config.outcomes?.length ? ctx.config.outcomes : mysteryBox.defaultConfig.outcomes,
        randomizeOrder: ctx.config.randomizeOutcomeOrder,
        prompt: ctx.config.prompt || ctx.t("Pick one to reveal your discount"),
        revealAnimation: ctx.config.revealAnimation,
        seed: ctx.config.seed,
      },
    });
  },
};

export default mysteryBox;
