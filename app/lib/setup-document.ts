import {
  validatePopupDocument,
  type PopupDocument,
} from "@email-popup/schema";
import { documentAssetIds } from "./editor-properties.ts";

export const SETUP_STEPS = ["template", "theme", "logo", "button", "publish"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type SetupLibraryImage = {
  url: string;
  label: string;
};

export const SETUP_STEP_LABELS: Record<SetupStep, string> = {
  template: "Template",
  theme: "Theme",
  logo: "Logo",
  button: "Floating button",
  publish: "Publish",
};

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

export function parseSetupStep(step: string | null, brandDone = false): SetupStep | null {
  if (brandDone) return "publish";
  if (!step) return null;
  return (SETUP_STEPS as readonly string[]).includes(step) ? (step as SetupStep) : null;
}

export function resolveSetupStep(input: {
  hasCampaign: boolean;
  step: string | null;
  brandDone?: boolean;
}): SetupStep {
  if (!input.hasCampaign) return "template";
  const parsed = parseSetupStep(input.step, Boolean(input.brandDone));
  if (!parsed || parsed === "template") return "theme";
  return parsed;
}

export function nextSetupStep(step: SetupStep): SetupStep | null {
  const index = SETUP_STEPS.indexOf(step);
  return SETUP_STEPS[index + 1] ?? null;
}

export function previousSetupStep(step: SetupStep): SetupStep | null {
  const index = SETUP_STEPS.indexOf(step);
  if (index <= 1) return null;
  return SETUP_STEPS[index - 1] ?? null;
}

export function parsePopupDocumentJson(raw: string, fallback: PopupDocument): PopupDocument {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const checked = validatePopupDocument(parsed);
    return checked.ok ? checked.document : fallback;
  } catch {
    return fallback;
  }
}

export function patchFloatingButton(
  doc: PopupDocument,
  input: { enabled: boolean; position?: PopupDocument["settings"]["floatingButton"]["position"]; label?: string },
): PopupDocument {
  const current = doc.settings.floatingButton;
  return {
    ...doc,
    settings: {
      ...doc.settings,
      floatingButton: {
        enabled: input.enabled,
        label: (input.label ?? current.label).trim() || "Open",
        position: input.position ?? current.position,
      },
    },
  };
}

export function allowedLogoType(mime: string, name: string): boolean {
  const lower = name.toLowerCase();
  if (mime === "image/png" || lower.endsWith(".png")) return true;
  if (mime === "image/jpeg" || mime === "image/jpg" || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return true;
  }
  if (mime === "image/webp" || lower.endsWith(".webp")) return true;
  if (mime === "image/gif" || lower.endsWith(".gif")) return true;
  return false;
}

export function libraryImageLabel(url: string): string {
  if (url.startsWith("data:")) return "Uploaded image";
  try {
    const path = new URL(url).pathname.split("/").filter(Boolean).pop() || url;
    return decodeURIComponent(path);
  } catch {
    return url.slice(0, 48);
  }
}

export function collectLibraryImages(urls: string[]): SetupLibraryImage[] {
  const seen = new Set<string>();
  const out: SetupLibraryImage[] = [];
  for (const raw of urls) {
    const url = raw.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, label: libraryImageLabel(url) });
  }
  return out.slice(0, 40);
}

export function libraryImagesFromDocuments(documents: PopupDocument[], extra: string[] = []): SetupLibraryImage[] {
  const urls = [...extra];
  for (const doc of documents) urls.push(...documentAssetIds(doc));
  return collectLibraryImages(urls);
}

export function filterLibraryImages(items: SetupLibraryImage[], query: string): SetupLibraryImage[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;
  return items.filter((item) => item.label.toLowerCase().includes(needle));
}
