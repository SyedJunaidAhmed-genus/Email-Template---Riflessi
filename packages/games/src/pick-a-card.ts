import type { ConfigField } from "@email-popup/schema";
import { mountCardReveal, type RevealAnimation } from "./card-reveal.ts";
import type { GameModule } from "./types.ts";
import type { OutcomeRow } from "./outcome-list.ts";

export type PickACardConfig = {
  cardCount: number;
  columns: number;
  cardBackImage?: string;
  outcomes: OutcomeRow[];
  randomizeOrder: boolean;
  prompt: string;
  allowMultiplePicks: boolean;
  revealAnimation: RevealAnimation;
  seed?: number;
};

export const pickACard: GameModule<PickACardConfig> = {
  id: "pick_a_card",
  version: 1,
  meta: {
    name: "Pick a Card",
    description: "Choose a card to reveal a discount.",
    category: "choice",
    thumbnail: "pick_a_card.svg",
    recommendedHeightPx: 280,
    supportsTiers: false,
  },
  configSchema: [
    { key: "cardCount", type: "number", label: "Cards", min: 3, max: 12, step: 1 },
    { key: "columns", type: "number", label: "Columns", min: 2, max: 4, step: 1 },
    { key: "cardBackImage", type: "image", label: "Card back" },
    { key: "outcomes", type: "outcome_list", label: "Outcomes", minItems: 1, maxItems: 12 },
    { key: "randomizeOrder", type: "toggle", label: "Shuffle what the other cards show" },
    { key: "prompt", type: "text", label: "Prompt", maxLength: 80 },
    { key: "allowMultiplePicks", type: "toggle", label: "Allow more than one pick" },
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
    cardCount: 6,
    columns: 3,
    outcomes: [
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "s2", label: "Free shipping", weight: 0 },
      { key: "s3", label: "5% OFF", weight: 0 },
    ],
    randomizeOrder: true,
    prompt: "Pick a card",
    allowMultiplePicks: false,
    revealAnimation: "flip",
  },
  validate(config) {
    const errors: string[] = [];
    if (config.cardCount < 3 || config.cardCount > 12) errors.push("Cards must be 3–12.");
    if (config.columns < 2 || config.columns > 4) errors.push("Columns must be 2–4.");
    if (!Array.isArray(config.outcomes) || config.outcomes.length < 1) {
      errors.push("Add at least one outcome.");
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount(ctx) {
    const count = Math.min(12, Math.max(3, Math.round(ctx.config.cardCount || 6)));
    const columns = Math.min(4, Math.max(2, Math.round(ctx.config.columns || 3)));
    return mountCardReveal({
      root: ctx.root,
      theme: ctx.theme,
      prefersReducedMotion: ctx.prefersReducedMotion,
      emit: ctx.emit,
      options: {
        count,
        columns,
        backImage: ctx.config.cardBackImage,
        outcomes: ctx.config.outcomes?.length ? ctx.config.outcomes : pickACard.defaultConfig.outcomes,
        randomizeOrder: ctx.config.randomizeOrder,
        prompt: ctx.config.prompt || ctx.t("Pick a card"),
        revealAnimation: ctx.config.revealAnimation,
        seed: ctx.config.seed,
        allowMultiplePicks: ctx.config.allowMultiplePicks,
        cardMinHeightPx: 96,
      },
    });
  },
};

export default pickACard;
