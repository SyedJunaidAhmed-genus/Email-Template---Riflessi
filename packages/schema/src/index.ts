/**
 * Popup document schema (SPEC Section 5).
 * Types and runtime validator live here. Do not define a second copy.
 */
import { z } from "zod";

export const POPUP_DOCUMENT_VERSION = 2 as const;

export const REQUIRED_COLOR_TOKENS = [
  "text",
  "background",
  "accent",
  "accentForeground",
] as const;

const FORBIDDEN_CSS = [
  /@import/i,
  /expression\s*\(/i,
  /behavior\s*:/i,
  /-moz-binding/i,
  /position\s*:\s*fixed/i,
];

export function sanitizeCustomCss(block: string): { ok: true } | { ok: false; error: string } {
  const text = block.trim();
  if (!text) return { ok: true };
  if (/[{}]/.test(text)) {
    return { ok: false, error: "Custom CSS must be a declaration block with no selectors or braces." };
  }
  for (const pattern of FORBIDDEN_CSS) {
    if (pattern.test(text)) {
      return { ok: false, error: "Custom CSS contains a forbidden construct." };
    }
  }
  const assetBase = process.env.ASSET_BASE_URL?.replace(/\/$/, "") ?? "";
  const urlPattern = /url\s*\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = urlPattern.exec(text)) !== null) {
    const href = match[2].trim();
    const allowed =
      Boolean(assetBase) &&
      (href === assetBase || href.startsWith(`${assetBase}/`));
    if (!allowed) {
      return { ok: false, error: "Custom CSS url() must point at the asset domain." };
    }
  }
  return { ok: true };
}

export type Len = { value: number; unit: "px" | "rem" | "%" | "vw" | "vh" | "auto" };
export type BoxLen = { top?: Len; right?: Len; bottom?: Len; left?: Len };

export type AnimName =
  | "none"
  | "fade"
  | "fade_up"
  | "fade_down"
  | "slide_up"
  | "slide_down"
  | "slide_left"
  | "slide_right"
  | "zoom_in"
  | "pop";

export type FontRef = {
  family: string;
  source: "google" | "system" | "custom";
  url?: string;
  weights: number[];
};

export type TextStyle = {
  fontRef: "display" | "body";
  size: number;
  sizeMobile?: number;
  weight: number;
  lineHeight: number;
  letterSpacing?: number;
  colorToken: string;
  transform?: "none" | "uppercase" | "capitalize";
};

export type ButtonStyle = {
  textStyle: string;
  backgroundToken: string;
  foregroundToken: string;
  borderWidth: number;
  borderToken?: string;
  radius: number;
  paddingX: number;
  paddingY: number;
  hover?: Partial<ButtonStyle>;
};

export type InputStyle = {
  textStyle: string;
  backgroundToken: string;
  borderToken: string;
  borderWidth: number;
  radius: number;
  paddingX: number;
  paddingY: number;
  placeholderToken: string;
  errorToken: string;
};

export type CardStyle = {
  backgroundToken: string;
  borderToken?: string;
  borderWidth: number;
  radius: number;
  shadow?: string;
};

export type ThemeTokens = {
  colors: Record<string, string>;
  fonts: { display: FontRef; body: FontRef };
  radius: { base: number };
  textStyles: Record<string, TextStyle>;
  buttonStyles: Record<string, ButtonStyle>;
  inputStyles: Record<string, InputStyle>;
  cardStyles: Record<string, CardStyle>;
};

export type Condition =
  | { op: "always" }
  | { op: "device"; is: "mobile" | "desktop" | "tablet" }
  | { op: "answer_equals"; questionKey: string; value: string }
  | { op: "answer_in"; questionKey: string; values: string[] }
  | { op: "property_equals"; key: string; value: string }
  | { op: "is_returning_visitor" }
  | { op: "already_subscribed" }
  | { op: "game_result"; is: "win" | "lose" }
  | { op: "game_score_at_least"; score: number }
  | { op: "and"; all: Condition[] }
  | { op: "or"; any: Condition[] }
  | { op: "not"; condition: Condition };

export type Action =
  | { kind: "goto_step"; stepId: string | "next" | "previous" }
  | { kind: "close" }
  | { kind: "set_property"; key: string; value: string }
  | { kind: "issue_reward"; rewardId: string }
  | { kind: "copy_code" }
  | { kind: "apply_discount_and_redirect"; url: string }
  | { kind: "open_url"; url: string; newTab: boolean }
  | { kind: "submit_form"; formId: string }
  | { kind: "branch"; condition: Condition; then: Action[]; otherwise: Action[] };

export type ElementType =
  | "placeholder"
  | "container"
  | "randomized_container"
  | "heading1"
  | "heading2"
  | "text"
  | "inline_text"
  | "image"
  | "icon"
  | "countdown"
  | "button"
  | "submit_button"
  | "plain_button"
  | "form"
  | "input_name"
  | "input_email"
  | "input_phone"
  | "input_birthday"
  | "checkbox"
  | "consent_block"
  | "choice_group"
  | "choice"
  | "game";

export type StyleBlock = {
  position?: "default" | "absolute" | "relative";
  inset?: { top?: Len; right?: Len; bottom?: Len; left?: Len };
  layout?: {
    direction: "row" | "column" | "row-reverse" | "column-reverse";
    alignMain: "start" | "center" | "end" | "space-between" | "space-around";
    alignCross: "start" | "center" | "end" | "stretch";
    gap?: Len;
    wrap: boolean;
    overflow: "visible" | "hidden";
  };
  size?: {
    width?: Len;
    minWidth?: Len;
    maxWidth?: Len;
    height?: Len;
    minHeight?: Len;
    maxHeight?: Len;
    grow?: boolean;
    shrink?: boolean;
  };
  padding?: BoxLen;
  margin?: BoxLen;
  border?: { width: number; token: string; style: "solid" | "dashed" };
  radius?: { tl: number; tr: number; br: number; bl: number };
  background?:
    | { kind: "none" }
    | { kind: "color"; token: string; opacity?: number }
    | { kind: "gradient"; stops: Array<{ token: string; at: number }>; angle: number }
    | {
        kind: "image";
        assetId: string;
        fit: "cover" | "contain";
        posX: number;
        posY: number;
      };
  opacity?: number;
  rotation?: number;
  shadow?: string;
  animation?: { style: AnimName; durationMs: number; delayMs: number };
  customCss?: string;
  responsive?: { mobile?: Partial<StyleBlock> };
};

export type ElementNode = {
  id: string;
  type: ElementType;
  name?: string;
  children?: ElementNode[];
  props: Record<string, unknown>;
  style: StyleBlock;
  styleRef?: string;
  visibility?: { mobile: boolean; desktop: boolean };
  actions?: Action[];
};

export type StepType =
  | "floating_button"
  | "game"
  | "question"
  | "capture_email"
  | "capture_phone"
  | "reward"
  | "message"
  | "custom";

export type Step = {
  id: string;
  type: StepType;
  name: string;
  content: ElementNode;
  onSubmit?: Action[];
  skipIf?: Condition;
  /** Present when the step was generated from an uploaded image (SPEC 17.1). */
  generatedFromImage?: { hash: string; path: string };
};

export type DocumentSettings = {
  layout:
    | "modal"
    | "banner_top"
    | "banner_bottom"
    | "slide_in"
    | "fullscreen"
    | "inline";
  inlineSelector?: string;
  overlay: { color: string; blur: number };
  closeButton: {
    enabled: boolean;
    delayMs: number;
    position: "top-right" | "top-left" | "outside-top-right";
  };
  dismissOnOverlayClick: boolean;
  dismissOnEscape: boolean;
  floatingButton: {
    enabled: boolean;
    label: string;
    position: "bottom-left" | "bottom-right" | "left-wall" | "right-wall";
  };
  a11yLabel: string;
  klaviyo?: {
    emailListId?: string;
    smsListId?: string;
  };
};

export type PopupDocument = {
  version: typeof POPUP_DOCUMENT_VERSION;
  id: string;
  name: string;
  theme: ThemeTokens;
  shell: ElementNode;
  steps: Step[];
  settings: DocumentSettings;
};

export type ConfigField =
  | { key: string; type: "text"; label: string; help?: string; maxLength?: number }
  | { key: string; type: "number"; label: string; min?: number; max?: number; step?: number; suffix?: string }
  | { key: string; type: "toggle"; label: string; help?: string; locked?: boolean }
  | { key: string; type: "select"; label: string; options: Array<{ value: string; label: string }> }
  | { key: string; type: "color_token"; label: string }
  | { key: string; type: "image"; label: string }
  | { key: string; type: "reward"; label: string }
  | {
      key: string;
      type: "outcome_list";
      label: string;
      minItems: number;
      maxItems: number;
      valueMode?: "weight" | "minScore";
    }
  | { key: string; type: "group"; label: string; fields: ConfigField[] };

export const DEFAULT_THEME_TOKENS: ThemeTokens = {
  colors: {
    text: "#111111",
    background: "#FFFFFF",
    accent: "#111111",
    accentForeground: "#FFFFFF",
  },
  fonts: {
    display: { family: "Inter", source: "google", weights: [600, 700] },
    body: { family: "Inter", source: "google", weights: [400, 500] },
  },
  radius: { base: 12 },
  textStyles: {
    heading1: {
      fontRef: "display",
      size: 34,
      weight: 700,
      lineHeight: 1.15,
      colorToken: "text",
    },
    heading2: {
      fontRef: "display",
      size: 26,
      weight: 700,
      lineHeight: 1.2,
      colorToken: "text",
    },
    heading: {
      fontRef: "display",
      size: 20,
      weight: 600,
      lineHeight: 1.3,
      colorToken: "text",
    },
    body1: {
      fontRef: "body",
      size: 17,
      weight: 500,
      lineHeight: 1.5,
      colorToken: "text",
    },
    body2: {
      fontRef: "body",
      size: 15,
      weight: 400,
      lineHeight: 1.5,
      colorToken: "text",
    },
    body: {
      fontRef: "body",
      size: 15,
      weight: 400,
      lineHeight: 1.5,
      colorToken: "text",
    },
    compliance: {
      fontRef: "body",
      size: 10,
      weight: 400,
      lineHeight: 1.4,
      colorToken: "text",
    },
    link: {
      fontRef: "body",
      size: 15,
      weight: 500,
      lineHeight: 1.5,
      colorToken: "accent",
    },
  },
  buttonStyles: {
    primary: {
      textStyle: "body1",
      backgroundToken: "accent",
      foregroundToken: "accentForeground",
      borderWidth: 0,
      radius: 12,
      paddingX: 16,
      paddingY: 13,
    },
    secondary: {
      textStyle: "body1",
      backgroundToken: "background",
      foregroundToken: "text",
      borderWidth: 1,
      borderToken: "text",
      radius: 12,
      paddingX: 16,
      paddingY: 13,
    },
    plain: {
      textStyle: "body2",
      backgroundToken: "background",
      foregroundToken: "text",
      borderWidth: 0,
      radius: 12,
      paddingX: 0,
      paddingY: 0,
    },
    icon: {
      textStyle: "body2",
      backgroundToken: "background",
      foregroundToken: "text",
      borderWidth: 0,
      radius: 12,
      paddingX: 0,
      paddingY: 0,
    },
  },
  inputStyles: {
    input: {
      textStyle: "body1",
      backgroundToken: "background",
      borderToken: "text",
      borderWidth: 1,
      radius: 12,
      paddingX: 14,
      paddingY: 12,
      placeholderToken: "text",
      errorToken: "text",
    },
  },
  cardStyles: {
    cardFace: {
      backgroundToken: "background",
      borderWidth: 0,
      radius: 12,
      shadow: "0 20px 60px rgba(0,0,0,.25)",
    },
    cardBack: {
      backgroundToken: "accent",
      borderWidth: 0,
      radius: 12,
    },
  },
};

const lenSchema: z.ZodType<Len> = z.object({
  value: z.number(),
  unit: z.enum(["px", "rem", "%", "vw", "vh", "auto"]),
});

const boxLenSchema: z.ZodType<BoxLen> = z.object({
  top: lenSchema.optional(),
  right: lenSchema.optional(),
  bottom: lenSchema.optional(),
  left: lenSchema.optional(),
});

const fontRefSchema: z.ZodType<FontRef> = z.object({
  family: z.string().min(1),
  source: z.enum(["google", "system", "custom"]),
  url: z.string().optional(),
  weights: z.array(z.number()),
});

const textStyleSchema: z.ZodType<TextStyle> = z.object({
  fontRef: z.enum(["display", "body"]),
  size: z.number(),
  sizeMobile: z.number().optional(),
  weight: z.number(),
  lineHeight: z.number(),
  letterSpacing: z.number().optional(),
  colorToken: z.string().min(1),
  transform: z.enum(["none", "uppercase", "capitalize"]).optional(),
});

const buttonStyleFields = {
  textStyle: z.string().min(1),
  backgroundToken: z.string().min(1),
  foregroundToken: z.string().min(1),
  borderWidth: z.number(),
  borderToken: z.string().optional(),
  radius: z.number(),
  paddingX: z.number(),
  paddingY: z.number(),
};

const buttonStyleSchema: z.ZodType<ButtonStyle> = z.object({
  ...buttonStyleFields,
  hover: z.object(buttonStyleFields).partial().optional(),
});

const inputStyleSchema: z.ZodType<InputStyle> = z.object({
  textStyle: z.string().min(1),
  backgroundToken: z.string().min(1),
  borderToken: z.string().min(1),
  borderWidth: z.number(),
  radius: z.number(),
  paddingX: z.number(),
  paddingY: z.number(),
  placeholderToken: z.string().min(1),
  errorToken: z.string().min(1),
});

const cardStyleSchema: z.ZodType<CardStyle> = z.object({
  backgroundToken: z.string().min(1),
  borderToken: z.string().optional(),
  borderWidth: z.number(),
  radius: z.number(),
  shadow: z.string().optional(),
});

const themeTokensSchema: z.ZodType<ThemeTokens> = z
  .object({
    colors: z.record(z.string(), z.string()),
    fonts: z.object({
      display: fontRefSchema,
      body: fontRefSchema,
    }),
    radius: z.object({ base: z.number() }),
    textStyles: z.record(z.string(), textStyleSchema),
    buttonStyles: z.record(z.string(), buttonStyleSchema),
    inputStyles: z.record(z.string(), inputStyleSchema),
    cardStyles: z.record(z.string(), cardStyleSchema),
  })
  .superRefine((theme, ctx) => {
    for (const token of REQUIRED_COLOR_TOKENS) {
      if (!theme.colors[token]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `theme.colors must include "${token}"`,
          path: ["colors", token],
        });
      }
    }
  });

const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion("op", [
    z.object({ op: z.literal("always") }),
    z.object({
      op: z.literal("device"),
      is: z.enum(["mobile", "desktop", "tablet"]),
    }),
    z.object({
      op: z.literal("answer_equals"),
      questionKey: z.string(),
      value: z.string(),
    }),
    z.object({
      op: z.literal("answer_in"),
      questionKey: z.string(),
      values: z.array(z.string()),
    }),
    z.object({
      op: z.literal("property_equals"),
      key: z.string(),
      value: z.string(),
    }),
    z.object({ op: z.literal("is_returning_visitor") }),
    z.object({ op: z.literal("already_subscribed") }),
    z.object({
      op: z.literal("game_result"),
      is: z.enum(["win", "lose"]),
    }),
    z.object({
      op: z.literal("game_score_at_least"),
      score: z.number(),
    }),
    z.object({ op: z.literal("and"), all: z.array(conditionSchema) }),
    z.object({ op: z.literal("or"), any: z.array(conditionSchema) }),
    z.object({ op: z.literal("not"), condition: conditionSchema }),
  ]),
);

const actionSchema: z.ZodType<Action> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("goto_step"),
      stepId: z.union([z.string(), z.literal("next"), z.literal("previous")]),
    }),
    z.object({ kind: z.literal("close") }),
    z.object({
      kind: z.literal("set_property"),
      key: z.string(),
      value: z.string(),
    }),
    z.object({ kind: z.literal("issue_reward"), rewardId: z.string() }),
    z.object({ kind: z.literal("copy_code") }),
    z.object({
      kind: z.literal("apply_discount_and_redirect"),
      url: z.string(),
    }),
    z.object({
      kind: z.literal("open_url"),
      url: z.string(),
      newTab: z.boolean(),
    }),
    z.object({ kind: z.literal("submit_form"), formId: z.string() }),
    z.object({
      kind: z.literal("branch"),
      condition: conditionSchema,
      then: z.array(actionSchema),
      otherwise: z.array(actionSchema),
    }),
  ]),
);

const animNameSchema = z.enum([
  "none",
  "fade",
  "fade_up",
  "fade_down",
  "slide_up",
  "slide_down",
  "slide_left",
  "slide_right",
  "zoom_in",
  "pop",
]);

const styleBlockSchema = z.lazy(() =>
  z
    .object({
      position: z.enum(["default", "absolute", "relative"]).optional(),
      inset: boxLenSchema.optional(),
      layout: z
        .object({
          direction: z.enum(["row", "column", "row-reverse", "column-reverse"]),
          alignMain: z.enum([
            "start",
            "center",
            "end",
            "space-between",
            "space-around",
          ]),
          alignCross: z.enum(["start", "center", "end", "stretch"]),
          gap: lenSchema.optional(),
          wrap: z.boolean(),
          overflow: z.enum(["visible", "hidden"]),
        })
        .optional(),
      size: z
        .object({
          width: lenSchema.optional(),
          minWidth: lenSchema.optional(),
          maxWidth: lenSchema.optional(),
          height: lenSchema.optional(),
          minHeight: lenSchema.optional(),
          maxHeight: lenSchema.optional(),
          grow: z.boolean().optional(),
          shrink: z.boolean().optional(),
        })
        .optional(),
      padding: boxLenSchema.optional(),
      margin: boxLenSchema.optional(),
      border: z
        .object({
          width: z.number(),
          token: z.string(),
          style: z.enum(["solid", "dashed"]),
        })
        .optional(),
      radius: z
        .object({
          tl: z.number(),
          tr: z.number(),
          br: z.number(),
          bl: z.number(),
        })
        .optional(),
      background: z
        .discriminatedUnion("kind", [
          z.object({ kind: z.literal("none") }),
          z.object({
            kind: z.literal("color"),
            token: z.string(),
            opacity: z.number().optional(),
          }),
          z.object({
            kind: z.literal("gradient"),
            stops: z.array(
              z.object({ token: z.string(), at: z.number() }),
            ),
            angle: z.number(),
          }),
          z.object({
            kind: z.literal("image"),
            assetId: z.string(),
            fit: z.enum(["cover", "contain"]),
            posX: z.number(),
            posY: z.number(),
          }),
        ])
        .optional(),
      opacity: z.number().optional(),
      rotation: z.number().optional(),
      shadow: z.string().optional(),
      animation: z
        .object({
          style: animNameSchema,
          durationMs: z.number(),
          delayMs: z.number(),
        })
        .optional(),
      customCss: z.string().optional(),
      responsive: z
        .object({ mobile: z.record(z.string(), z.unknown()).optional() })
        .optional(),
    })
    .superRefine((style, ctx) => {
      if (style.customCss) {
        const result = sanitizeCustomCss(style.customCss);
        if (!result.ok) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: result.error,
            path: ["customCss"],
          });
        }
      }
    }),
);

const elementTypeSchema = z.enum([
  "placeholder",
  "container",
  "randomized_container",
  "heading1",
  "heading2",
  "text",
  "inline_text",
  "image",
  "icon",
  "countdown",
  "button",
  "submit_button",
  "plain_button",
  "form",
  "input_name",
  "input_email",
  "input_phone",
  "input_birthday",
  "checkbox",
  "consent_block",
  "choice_group",
  "choice",
  "game",
]);

function propsIssue(
  ctx: z.RefinementCtx,
  message: string,
): void {
  ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["props"] });
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function validateElementProps(
  node: { type: ElementType; props: Record<string, unknown> },
  ctx: z.RefinementCtx,
): void {
  const p = node.props;
  switch (node.type) {
    case "placeholder":
    case "container":
      return;
    case "randomized_container":
      if (typeof p.randomizeChildren !== "boolean") {
        propsIssue(ctx, "randomized_container requires randomizeChildren: boolean");
      }
      return;
    case "heading1":
    case "heading2":
    case "text":
    case "inline_text":
      if (typeof p.content !== "string" || typeof p.expressionsEnabled !== "boolean") {
        propsIssue(ctx, `${node.type} requires content: string and expressionsEnabled: boolean`);
      }
      return;
    case "image": {
      const alt = asString(p.alt);
      if (typeof p.assetId !== "string" || !alt || alt.trim() === "") {
        propsIssue(ctx, "image requires assetId and non-empty alt");
      }
      return;
    }
    case "icon":
      if (typeof p.name !== "string" || typeof p.size !== "number") {
        propsIssue(ctx, "icon requires name: string and size: number");
      }
      return;
    case "countdown":
      if (
        !(p.endsAt === null || typeof p.endsAt === "string") ||
        !(p.durationMinutes === null || typeof p.durationMinutes === "number") ||
        typeof p.expiredText !== "string"
      ) {
        propsIssue(
          ctx,
          "countdown requires endsAt, durationMinutes, and expiredText",
        );
      }
      return;
    case "button":
    case "plain_button":
      if (typeof p.label !== "string") {
        propsIssue(ctx, `${node.type} requires label: string`);
      }
      return;
    case "submit_button":
      if (typeof p.label !== "string" || typeof p.submitsForm !== "string") {
        propsIssue(ctx, "submit_button requires label and submitsForm");
      }
      return;
    case "form":
      if (typeof p.id !== "string" || !p.id) {
        propsIssue(ctx, "form requires id: string");
      }
      return;
    case "input_name":
      if (
        p.field !== "first" &&
        p.field !== "last" &&
        p.field !== "full"
      ) {
        propsIssue(ctx, "input_name.field must be first | last | full");
      }
      if (
        typeof p.placeholder !== "string" ||
        asBoolean(p.required) === undefined ||
        typeof p.errorEmpty !== "string"
      ) {
        propsIssue(ctx, "input_name requires placeholder, required, errorEmpty");
      }
      return;
    case "input_email":
      if (
        typeof p.placeholder !== "string" ||
        asBoolean(p.required) === undefined ||
        typeof p.errorEmpty !== "string" ||
        typeof p.errorInvalid !== "string"
      ) {
        propsIssue(ctx, "input_email requires placeholder, required, errorEmpty, errorInvalid");
      }
      return;
    case "input_phone":
      if (
        typeof p.placeholder !== "string" ||
        asBoolean(p.required) === undefined ||
        typeof p.defaultCountry !== "string" ||
        typeof p.errorEmpty !== "string" ||
        typeof p.errorInvalid !== "string"
      ) {
        propsIssue(
          ctx,
          "input_phone requires placeholder, required, defaultCountry, errorEmpty, errorInvalid",
        );
      }
      return;
    case "input_birthday":
      if (
        (p.format !== "MM/DD" && p.format !== "MM/DD/YYYY") ||
        asBoolean(p.required) === undefined
      ) {
        propsIssue(ctx, "input_birthday requires format MM/DD | MM/DD/YYYY and required");
      }
      return;
    case "checkbox":
      if (
        typeof p.label !== "string" ||
        asBoolean(p.required) === undefined ||
        asBoolean(p.defaultChecked) === undefined ||
        typeof p.propertyKey !== "string"
      ) {
        propsIssue(ctx, "checkbox requires label, required, defaultChecked, propertyKey");
      }
      return;
    case "consent_block":
      if (
        (p.channel !== "sms" && p.channel !== "email") ||
        asBoolean(p.requireExplicitCheckbox) === undefined
      ) {
        propsIssue(
          ctx,
          "consent_block requires channel sms|email and requireExplicitCheckbox",
        );
      }
      return;
    case "choice_group":
      if (
        typeof p.questionKey !== "string" ||
        typeof p.questionText !== "string" ||
        asBoolean(p.multiSelect) === undefined
      ) {
        propsIssue(ctx, "choice_group requires questionKey, questionText, multiSelect");
      }
      return;
    case "choice":
      if (typeof p.label !== "string" || typeof p.value !== "string") {
        propsIssue(ctx, "choice requires label and value");
      }
      return;
    case "game":
      if (typeof p.gameId !== "string" || p.config === undefined) {
        propsIssue(ctx, "game requires gameId and config");
      }
      return;
    default:
      return;
  }
}

const elementNodeSchema: z.ZodType<ElementNode> = z.lazy(() =>
  z
    .object({
      id: z.string().min(1),
      type: elementTypeSchema,
      name: z.string().optional(),
      children: z.array(elementNodeSchema).optional(),
      props: z.record(z.string(), z.unknown()),
      style: styleBlockSchema,
      styleRef: z.string().optional(),
      visibility: z
        .object({ mobile: z.boolean(), desktop: z.boolean() })
        .optional(),
      actions: z.array(actionSchema).optional(),
    })
    .superRefine((node, ctx) => validateElementProps(node, ctx)),
);

const stepSchema: z.ZodType<Step> = z.object({
  id: z.string().min(1),
  type: z.enum([
    "floating_button",
    "game",
    "question",
    "capture_email",
    "capture_phone",
    "reward",
    "message",
    "custom",
  ]),
  name: z.string().min(1),
  content: elementNodeSchema,
  onSubmit: z.array(actionSchema).optional(),
  skipIf: conditionSchema.optional(),
  generatedFromImage: z.object({ hash: z.string().min(1), path: z.string().min(1) }).optional(),
});

const documentSettingsSchema = z
  .object({
    layout: z.enum([
      "modal",
      "banner_top",
      "banner_bottom",
      "slide_in",
      "fullscreen",
      "inline",
    ]),
    inlineSelector: z.string().optional(),
    overlay: z.object({ color: z.string(), blur: z.number() }),
    closeButton: z.object({
      enabled: z.boolean(),
      delayMs: z.number().min(0).max(3000),
      position: z.enum(["top-right", "top-left", "outside-top-right"]),
    }),
    dismissOnOverlayClick: z.boolean(),
    dismissOnEscape: z.boolean().default(true),
    floatingButton: z.object({
      enabled: z.boolean(),
      label: z.string(),
      position: z.enum(["bottom-left", "bottom-right", "left-wall", "right-wall"]),
    }),
    a11yLabel: z.string().min(1),
    klaviyo: z
      .object({
        emailListId: z.string().optional(),
        smsListId: z.string().optional(),
      })
      .optional(),
  })
  .superRefine((settings, ctx) => {
    if (settings.layout === "inline" && !settings.inlineSelector) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "inlineSelector is required when layout is inline",
        path: ["inlineSelector"],
      });
    }
  });

export const popupDocumentSchema = z
  .object({
    version: z.literal(POPUP_DOCUMENT_VERSION),
    id: z.string().min(1),
    name: z.string().min(1),
    theme: themeTokensSchema,
    shell: elementNodeSchema,
    steps: z.array(stepSchema).min(1),
    settings: documentSettingsSchema,
  })
  .superRefine((doc, ctx) => {
    const count = countPlaceholders(doc.shell);
    if (count !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `shell must contain exactly one placeholder (found ${count})`,
        path: ["shell"],
      });
    }
    for (const [index, step] of doc.steps.entries()) {
      if (nodeTreeHasType(step.content, "input_phone") && !nodeTreeHasSmsConsent(step.content)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "phone-capture steps require a consent_block with channel sms",
          path: ["steps", index],
        });
      }
    }
  });

export function countPlaceholders(node: ElementNode): number {
  const self = node.type === "placeholder" ? 1 : 0;
  const kids = node.children ?? [];
  return self + kids.reduce((sum, child) => sum + countPlaceholders(child), 0);
}

export function nodeTreeHasType(node: ElementNode, type: ElementType): boolean {
  if (node.type === type) return true;
  return (node.children ?? []).some((child) => nodeTreeHasType(child, type));
}

export function nodeTreeHasSmsConsent(node: ElementNode): boolean {
  if (node.type === "consent_block" && node.props.channel === "sms") return true;
  return (node.children ?? []).some((child) => nodeTreeHasSmsConsent(child));
}

export function documentCollectsPhone(doc: PopupDocument): boolean {
  return doc.steps.some((step) => nodeTreeHasType(step.content, "input_phone"));
}

export const ELEMENT_TYPES = elementTypeSchema.options;

export type ValidateElementNodeResult =
  | { ok: true; node: ElementNode }
  | { ok: false; errors: string[] };

export function validateElementNode(input: unknown): ValidateElementNodeResult {
  const parsed = elementNodeSchema.safeParse(input);
  if (parsed.success) return { ok: true, node: parsed.data };
  return {
    ok: false,
    errors: parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    }),
  };
}

export type ValidatePopupDocumentResult =
  | { ok: true; document: PopupDocument }
  | { ok: false; errors: string[] };

export function validatePopupDocument(
  input: unknown,
): ValidatePopupDocumentResult {
  const parsed = popupDocumentSchema.safeParse(input);
  if (parsed.success) {
    return { ok: true, document: parsed.data };
  }
  return {
    ok: false,
    errors: parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    }),
  };
}

export function canRenderDocumentVersion(
  version: number,
  rendererVersion = POPUP_DOCUMENT_VERSION,
): boolean {
  return version <= rendererVersion;
}
