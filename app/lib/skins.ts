import type { ElementNode, FontRef, PopupDocument } from "@email-popup/schema";
import { skeletonDocument, type SkeletonId } from "./skeletons.ts";

export const SKIN_IDS = ["studio", "nocturne", "sunbeam", "plainspoken", "strip"] as const;
export type SkinId = (typeof SKIN_IDS)[number];

export type SkinLayout = "split_image" | "image_top" | "full_bleed" | "card_center" | "banner";

export type CopySet = {
  headline: string;
  body: string;
  submit: string;
  dismiss: string;
  rewardHeadline: string;
  rewardBody: string;
};

export type Skin = {
  id: SkinId;
  name: string;
  layout: SkinLayout;
  palette: { text: string; background: string; accent: string; accentForeground: string };
  fonts: { display: FontRef; body: FontRef };
  radius: number;
  assets: { hero?: string; pattern?: string; mask?: string };
  copy: CopySet;
  thumbnail: string;
};

const inter: FontRef = { family: "Inter", source: "google", weights: [400, 500, 600, 700] };

function layoutThumbnail(markup: string): string {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">${markup}</svg>`,
  )}`;
}

function photo(id: string): string {
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&h=1000&q=80`;
}

export const SKINS: Skin[] = [
  {
    id: "studio",
    name: "Studio",
    layout: "split_image",
    palette: { text: "#1A1714", background: "#F7F1E8", accent: "#1A1714", accentForeground: "#F7F1E8" },
    fonts: { display: inter, body: inter },
    radius: 12,
    assets: { hero: photo("photo-1441986300917-64674bd600d8") },
    thumbnail: photo("photo-1441986300917-64674bd600d8"),
    copy: {
      headline: "Get 10% off your first order",
      body: "Join the list for new drops and exclusive offers.",
      submit: "Unlock my discount",
      dismiss: "No thanks",
      rewardHeadline: "You're in",
      rewardBody: "Your code is on its way. Check your inbox.",
    },
  },
  {
    id: "nocturne",
    name: "Nocturne",
    layout: "full_bleed",
    palette: { text: "#F4EFE6", background: "#141210", accent: "#F4EFE6", accentForeground: "#141210" },
    fonts: { display: inter, body: inter },
    radius: 8,
    assets: { hero: photo("photo-1519681393784-d120267933ba") },
    thumbnail: photo("photo-1519681393784-d120267933ba"),
    copy: {
      headline: "Stay a minute",
      body: "Late-night drops, members-only prices. Enter your email.",
      submit: "Keep me in",
      dismiss: "No thanks",
      rewardHeadline: "You're on the list",
      rewardBody: "Watch your inbox — the code is coming.",
    },
  },
  {
    id: "sunbeam",
    name: "Sunbeam",
    layout: "image_top",
    palette: { text: "#3B2A12", background: "#FFF6E8", accent: "#C45A1A", accentForeground: "#FFFFFF" },
    fonts: { display: inter, body: inter },
    radius: 16,
    assets: { hero: photo("photo-1487412720507-e7ab37603c6f") },
    thumbnail: photo("photo-1487412720507-e7ab37603c6f"),
    copy: {
      headline: "A little something for signing up",
      body: "10% off your first order, plus first look at what's new.",
      submit: "Get my 10%",
      dismiss: "No thanks",
      rewardHeadline: "Nice one",
      rewardBody: "Check your inbox for the code.",
    },
  },
  {
    id: "plainspoken",
    name: "Plainspoken",
    layout: "card_center",
    palette: { text: "#111111", background: "#FFFFFF", accent: "#111111", accentForeground: "#FFFFFF" },
    fonts: { display: inter, body: inter },
    radius: 8,
    assets: {},
    thumbnail: layoutThumbnail(
      `<rect width="640" height="400" fill="#F4F4F4"/>` +
        `<rect x="170" y="64" width="300" height="272" rx="12" fill="#FFFFFF" stroke="#111111" stroke-opacity="0.16"/>` +
        `<rect x="206" y="104" width="188" height="16" rx="3" fill="#111111"/>` +
        `<rect x="206" y="136" width="150" height="10" rx="3" fill="#111111" opacity="0.35"/>` +
        `<rect x="206" y="156" width="120" height="10" rx="3" fill="#111111" opacity="0.35"/>` +
        `<rect x="206" y="204" width="228" height="44" rx="8" fill="#111111"/>` +
        `<rect x="206" y="268" width="96" height="10" rx="3" fill="#111111" opacity="0.35"/>`,
    ),
    copy: {
      headline: "Email for 10% off",
      body: "One email. A discount. That's it.",
      submit: "Get the code",
      dismiss: "No thanks",
      rewardHeadline: "Done",
      rewardBody: "The code is in your inbox.",
    },
  },
  {
    id: "strip",
    name: "Strip",
    layout: "banner",
    palette: { text: "#111111", background: "#FFFFFF", accent: "#111111", accentForeground: "#FFFFFF" },
    fonts: { display: inter, body: inter },
    radius: 0,
    assets: {},
    thumbnail: layoutThumbnail(
      `<rect width="640" height="400" fill="#F4F4F4"/>` +
        `<rect x="0" y="292" width="640" height="108" fill="#111111"/>` +
        `<rect x="36" y="324" width="220" height="14" rx="3" fill="#FFFFFF"/>` +
        `<rect x="36" y="350" width="150" height="10" rx="3" fill="#FFFFFF" opacity="0.65"/>` +
        `<rect x="456" y="322" width="148" height="44" rx="8" fill="#FFFFFF"/>`,
    ),
    copy: {
      headline: "10% off your first order",
      body: "Enter your email. No modal.",
      submit: "Get it",
      dismiss: "No thanks",
      rewardHeadline: "You're in",
      rewardBody: "Code sent.",
    },
  },
];

export function isSkinId(value: string): value is SkinId {
  return (SKIN_IDS as readonly string[]).includes(value);
}

export function getSkin(id: string): Skin | null {
  return SKINS.find((skin) => skin.id === id) ?? null;
}

function mapNodes(node: ElementNode, visit: (node: ElementNode) => ElementNode): ElementNode {
  const next = visit({ ...node, children: node.children?.map((child) => mapNodes(child, visit)) });
  return next;
}

function applyCopy(root: ElementNode, copy: CopySet, stepType: string): ElementNode {
  const restyle = stepType === "capture_email" || stepType === "reward";
  let headingDone = false;
  let textDone = false;
  let submitDone = false;
  let dismissDone = false;
  return mapNodes(root, (node) => {
    if (restyle && node.type === "heading1" && !headingDone) {
      headingDone = true;
      const content = stepType === "reward" ? copy.rewardHeadline : copy.headline;
      return { ...node, props: { ...node.props, content } };
    }
    if (restyle && node.type === "text" && !textDone) {
      textDone = true;
      const content = stepType === "reward" ? copy.rewardBody : copy.body;
      return { ...node, props: { ...node.props, content } };
    }
    if (restyle && node.type === "submit_button" && !submitDone) {
      submitDone = true;
      return { ...node, props: { ...node.props, label: copy.submit } };
    }
    if (node.type === "plain_button" && !dismissDone) {
      dismissDone = true;
      return { ...node, props: { ...node.props, label: copy.dismiss } };
    }
    return node;
  });
}

function photoSide(skinId: string, steps: PopupDocument["steps"]): "left" | "right" {
  const signature = `${skinId}:${steps.map((step) => step.type).join(">")}`;
  let hash = 2166136261;
  for (const char of signature) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? "left" : "right";
}

function photoNode(id: string, assetId: string): ElementNode {
  return {
    id,
    type: "image",
    name: "Photo",
    props: { assetId, alt: "Photo" },
    visibility: { mobile: false, desktop: true },
    style: {
      size: { height: { value: 420, unit: "px" }, shrink: false },
      customCss: "flex:0 0 42%;object-fit:cover;display:block;align-self:stretch",
      responsive: {
        mobile: {
          size: { width: { value: 100, unit: "%" }, height: { value: 200, unit: "px" } },
          customCss: "flex:none;object-fit:cover;display:block;width:100%;height:200px",
        },
      },
    },
  };
}

function boxLayout(
  direction: "row" | "column",
  alignMain: "start" | "center" = "start",
  gap = 12,
  alignCross: "start" | "center" | "stretch" = "stretch",
): NonNullable<ElementNode["style"]>["layout"] {
  return {
    direction,
    alignMain,
    alignCross,
    gap: { value: gap, unit: "px" },
    wrap: false,
    overflow: "visible",
  };
}

function mobileContentLayout(): NonNullable<ElementNode["style"]>["layout"] {
  return boxLayout("column", "center", 12, "center");
}

function withStepGap(node: ElementNode): ElementNode {
  const stacks = node.type === "container" || node.type === "form" || node.type === "choice_group";
  const layout = node.style.layout;
  return {
    ...node,
    style: stacks
      ? {
          ...node.style,
          layout: {
            direction: layout?.direction ?? "column",
            alignMain: layout?.alignMain ?? "start",
            alignCross: layout?.alignCross ?? "stretch",
            gap: { value: 5, unit: "px" },
            wrap: layout?.wrap ?? false,
            overflow: layout?.overflow ?? "visible",
          },
        }
      : node.style,
    children: node.children?.map(withStepGap),
  };
}

function applyLayout(doc: PopupDocument, skin: Skin): PopupDocument {
  const layout =
    skin.layout === "banner"
      ? "banner_bottom"
      : skin.layout === "full_bleed"
        ? "fullscreen"
        : "modal";
  const overlay =
    skin.layout === "full_bleed"
      ? { color: "rgba(20,18,16,0.55)", blur: 0 }
      : doc.settings.overlay;
  const hero = skin.assets.hero;
  const sidePhoto = Boolean(hero) && (skin.layout === "split_image" || skin.layout === "image_top" || skin.layout === "full_bleed");
  const shell =
    skin.layout === "full_bleed"
      ? {
          ...doc.shell,
          style: {
            ...doc.shell.style,
            position: "relative" as const,
            size: {
              ...doc.shell.style.size,
              width: { value: 100, unit: "%" as const },
              height: { value: 100, unit: "%" as const },
            },
          },
        }
      : doc.shell;
  const maxW = { value: 360, unit: "px" as const };
  const side = photoSide(skin.id, doc.steps);
  let steps = doc.steps;
  steps = steps.map((step, index) => {
    const centered = step.type === "game" || step.type === "question";
    const body = index === 0 ? step.content : withStepGap(step.content);
    if (!hero || !sidePhoto) {
      return {
        ...step,
        content: {
          id: `${body.id}_stage`,
          type: "container",
          props: {},
          style: {
            layout: boxLayout("column", centered ? "center" : "start"),
            size: { width: { value: 100, unit: "%" }, minHeight: { value: 320, unit: "px" } },
            responsive: { mobile: { layout: mobileContentLayout() } },
          },
          children: [body],
        },
      };
    }
    const photo = photoNode(`${doc.id}_${step.id}_photo`, hero);
    const activity = {
      id: `${step.content.id}_col`,
      type: "container" as const,
      props: {},
      style: {
        layout: boxLayout("column", centered ? "center" : "start"),
        size: { grow: true },
        responsive: { mobile: { layout: mobileContentLayout() } },
      },
      children: [body],
    };
    return {
      ...step,
      content: {
        id: `${step.content.id}_split`,
        type: "container",
        props: {},
        style: {
          layout: boxLayout("row"),
          size: { width: { value: 100, unit: "%" }, minHeight: { value: 320, unit: "px" } },
            responsive: { mobile: { layout: mobileContentLayout() } },
        },
        children: side === "left" ? [photo, activity] : [activity, photo],
      },
    };
  });
  if (skin.layout === "card_center") {
    steps = steps.map((step, index) =>
      index !== 0
        ? step
        : {
            ...step,
            content: {
              ...step.content,
              style: {
                ...step.content.style,
                size: { ...step.content.style.size, maxWidth: maxW, width: { value: 100, unit: "%" } },
              },
            },
          },
    );
  }
  return {
    ...doc,
    shell,
    steps,
    settings: { ...doc.settings, layout, overlay },
  };
}

export function applySkin(doc: PopupDocument, skin: Skin): PopupDocument {
  const themed: PopupDocument = {
    ...doc,
    name: `${doc.name} · ${skin.name}`,
    theme: {
      ...doc.theme,
      colors: {
        ...doc.theme.colors,
        text: skin.palette.text,
        background: skin.palette.background,
        accent: skin.palette.accent,
        accentForeground: skin.palette.accentForeground,
      },
      fonts: skin.fonts,
      radius: { ...doc.theme.radius, base: skin.radius },
    },
    steps: doc.steps.map((step) => ({
      ...step,
      content: applyCopy(step.content, skin.copy, step.type),
    })),
    settings: {
      ...doc.settings,
      closeButton: { ...doc.settings.closeButton, delayMs: 0 },
      a11yLabel: `${doc.name} · ${skin.name}`,
    },
  };
  return applyLayout(themed, skin);
}

export function skinnedDocument(
  skeletonId: SkeletonId,
  skinId: SkinId,
  documentId: string,
  name: string,
): PopupDocument {
  const skin = getSkin(skinId);
  if (!skin) return skeletonDocument(skeletonId, documentId, name);
  return applySkin(skeletonDocument(skeletonId, documentId, name), skin);
}
