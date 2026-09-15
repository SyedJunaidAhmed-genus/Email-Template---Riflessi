import type { ElementNode, PopupDocument, ThemeTokens } from "@email-popup/schema";

type LegacyConfig = {
  headline?: string;
  subheadline?: string;
  buttonText?: string;
  collectEmail?: boolean;
  collectSms?: boolean;
  trigger?: { type?: string; delayMs?: number; scrollPercent?: number };
  frequencyDays?: number;
  holdoutPercent?: number;
  design?: { background?: string; text?: string; accent?: string; overlay?: string };
};

export type LegacyCampaign = {
  id: string;
  name?: string;
  document?: PopupDocument;
  holdoutPercent?: number;
  frequency?: {
    reshowAfterCloseDays?: number;
    suppressIfAnyPopupSeenDays?: number;
    preloadImages?: boolean;
  };
  triggers?: unknown;
  targeting?: unknown;
  variants?: Array<{
    id?: string;
    weight?: number;
    traffic_weight?: number;
    document?: PopupDocument;
  }>;
  config?: LegacyConfig;
};

const theme = (config: LegacyConfig): ThemeTokens => ({
  colors: {
    text: config.design?.text || "#111111",
    background: config.design?.background || "#FFFFFF",
    accent: config.design?.accent || "#111111",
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
      size: 28,
      weight: 700,
      lineHeight: 1.15,
      colorToken: "text",
    },
    body: {
      fontRef: "body",
      size: 15,
      weight: 400,
      lineHeight: 1.5,
      colorToken: "text",
    },
  },
  buttonStyles: {
    primary: {
      textStyle: "body",
      backgroundToken: "accent",
      foregroundToken: "accentForeground",
      borderWidth: 0,
      radius: 12,
      paddingX: 16,
      paddingY: 13,
    },
  },
  inputStyles: {
    input: {
      textStyle: "body",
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
  },
});

export function documentForCampaign(
  campaign: LegacyCampaign,
  variantId?: string,
): PopupDocument | null {
  const variants = Array.isArray(campaign.variants) ? campaign.variants : [];
  if (variantId) {
    const match = variants.find((row) => String(row?.id || "") === variantId);
    if (match?.document?.version) return match.document;
  }
  const firstDoc = variants.find((row) => row?.document?.version)?.document;
  if (firstDoc) return firstDoc;
  return campaignToDocument(campaign);
}

export function campaignToDocument(campaign: LegacyCampaign): PopupDocument | null {
  if (campaign.document?.version) return campaign.document;
  const config = campaign.config || {};
  const children: ElementNode[] = [
    {
      id: "headline",
      type: "heading1",
      props: { content: config.headline || "Join the list", expressionsEnabled: false },
      style: {},
    },
  ];
  if (config.subheadline) {
    children.push({
      id: "sub",
      type: "text",
      props: { content: config.subheadline, expressionsEnabled: false },
      style: {},
    });
  }
  if (config.collectEmail !== false) {
    children.push({
      id: "email",
      type: "input_email",
      props: { placeholder: "Email address", required: true, errorEmpty: "Required", errorInvalid: "Invalid" },
      style: {},
    });
  }
  if (config.collectSms) {
    children.push({
      id: "phone",
      type: "input_phone",
      props: {
        placeholder: "Phone (optional)",
        required: false,
        defaultCountry: "US",
        errorEmpty: "",
        errorInvalid: "Invalid",
      },
      style: {},
    });
    children.push({
      id: "sms_consent",
      type: "consent_block",
      props: { channel: "sms", requireExplicitCheckbox: true },
      style: {},
    });
  }
  children.push({
    id: "go",
    type: "submit_button",
    props: { label: config.buttonText || "Subscribe", submitsForm: "ep-form" },
    style: {},
  });
  return {
    version: 2,
    id: campaign.id,
    name: campaign.name || "Campaign",
    theme: theme(config),
    shell: {
      id: "shell",
      type: "container",
      props: {},
      style: {},
      children: [{ id: "ph", type: "placeholder", props: {}, style: {} }],
    },
    steps: [
      {
        id: "s_capture",
        type: "capture_email",
        name: "Capture",
        content: { id: "form", type: "form", props: { id: "ep-form" }, style: {}, children },
      },
    ],
    settings: {
      layout: "modal",
      overlay: { color: config.design?.overlay || "rgba(0,0,0,0.45)", blur: 0 },
      closeButton: { enabled: true, delayMs: 0, position: "top-right" },
      dismissOnOverlayClick: true,
      dismissOnEscape: true,
      floatingButton: { enabled: false, label: "Open", position: "bottom-right" },
      a11yLabel: config.headline || "Email signup",
    },
  };
}
