import type { ConfigField } from "@email-popup/schema";
import type { GameModule } from "./types.ts";

export type WheelSlice = {
  key: string;
  label: string;
  rewardId?: string;
  weight: number;
  colorToken: string;
};

export type SpinWheelConfig = {
  slices: WheelSlice[];
  spinDurationMs: number;
  settleDelayMs: number;
  pointerPosition: "top" | "right";
  buttonLabel: string;
  allowSecondSpin: boolean;
  seed?: number;
};

const slicesField: ConfigField = {
  key: "slices",
  type: "outcome_list",
  label: "Slices",
  minItems: 2,
  maxItems: 12,
};

export const spinWheel: GameModule<SpinWheelConfig> = {
  id: "spin_wheel",
  version: 1,
  meta: {
    name: "Spin the Wheel",
    description: "A themed wheel that lands on a configured reward.",
    category: "reveal",
    thumbnail: "spin_wheel.svg",
    recommendedHeightPx: 360,
    supportsTiers: false,
  },
  configSchema: [
    slicesField,
    {
      key: "spinDurationMs",
      type: "number",
      label: "Spin duration",
      min: 2000,
      max: 8000,
      step: 100,
      suffix: "ms",
    },
    {
      key: "settleDelayMs",
      type: "number",
      label: "Settle delay",
      min: 0,
      max: 3000,
      step: 100,
      suffix: "ms",
    },
    {
      key: "pointerPosition",
      type: "select",
      label: "Pointer",
      options: [
        { value: "top", label: "Top" },
        { value: "right", label: "Right" },
      ],
    },
    { key: "buttonLabel", type: "text", label: "Button label", maxLength: 40 },
    { key: "allowSecondSpin", type: "toggle", label: "Allow a second spin" },
  ],
  defaultConfig: {
    slices: [
      { key: "win", label: "10% OFF", weight: 100, colorToken: "accent" },
      { key: "s2", label: "Free shipping", weight: 0, colorToken: "background" },
      { key: "s3", label: "15% OFF", weight: 0, colorToken: "accent" },
      { key: "s4", label: "5% OFF", weight: 0, colorToken: "background" },
      { key: "s5", label: "20% OFF", weight: 0, colorToken: "accent" },
      { key: "s6", label: "Mystery gift", weight: 0, colorToken: "background" },
      { key: "s7", label: "BOGO", weight: 0, colorToken: "accent" },
      { key: "s8", label: "VIP access", weight: 0, colorToken: "background" },
    ],
    spinDurationMs: 5000,
    settleDelayMs: 1500,
    pointerPosition: "top",
    buttonLabel: "SPIN TO WIN",
    allowSecondSpin: false,
  },
  validate(config) {
    const errors: string[] = [];
    const slices = config?.slices;
    if (!Array.isArray(slices) || slices.length < 2 || slices.length > 12) {
      errors.push("Slices must be between 2 and 12.");
    } else {
      for (const slice of slices) {
        if (!slice.key) errors.push("Every slice needs a key.");
        if (!slice.label) errors.push("Every slice needs a label.");
        if (slice.weight < 0 || slice.weight > 100) errors.push("Slice weight must be 0–100.");
      }
    }
    if (config.spinDurationMs < 2000 || config.spinDurationMs > 8000) {
      errors.push("Spin duration must be 2000–8000 ms.");
    }
    if (config.settleDelayMs < 0 || config.settleDelayMs > 3000) {
      errors.push("Settle delay must be 0–3000 ms.");
    }
    if (config.pointerPosition !== "top" && config.pointerPosition !== "right") {
      errors.push("Pointer must be top or right.");
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  },
  mount(ctx) {
    ctx.root.replaceChildren();
    return {
      destroy() {
        ctx.root.replaceChildren();
      },
    };
  },
};

export default spinWheel;
