import type { PopupDocument, ThemeTokens } from "@email-popup/schema";

export type BrandColorSet = {
  id: string;
  label: string;
  colors: {
    text: string;
    background: string;
    accent: string;
    accentForeground: string;
  };
};

export type BrandImportPreview = {
  schemes: BrandColorSet[];
  fonts: { display: string | null; body: string | null };
  radius: number | null;
};

export const EMPTY_BRAND_IMPORT: BrandImportPreview = {
  schemes: [],
  fonts: { display: null, body: null },
  radius: null,
};

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function parseThemeSettingsJson(content: string): Record<string, unknown> | null {
  const cleaned = content.trim().replace(/\/\*[\s\S]*?\*\//g, "").trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function hex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!HEX.test(trimmed)) return null;
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return trimmed.slice(0, 7).toUpperCase();
}

function pickColor(settings: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const found = hex(settings[key]);
    if (found) return found;
  }
  return null;
}

function schemeFromSettings(id: string, label: string, settings: Record<string, unknown>): BrandColorSet | null {
  const background = pickColor(settings, ["background", "colors_background", "color_background"]);
  const text = pickColor(settings, ["text", "colors_text", "color_text", "foreground"]);
  const accent = pickColor(settings, [
    "button",
    "accent",
    "colors_accent",
    "color_accent",
    "primary",
    "button_background",
  ]);
  const accentForeground = pickColor(settings, [
    "button_label",
    "accentForeground",
    "colors_solid_button_labels",
    "color_button_text",
  ]);
  if (!background && !text && !accent) return null;
  return {
    id,
    label,
    colors: {
      background: background || "#FFFFFF",
      text: text || "#111111",
      accent: accent || text || "#111111",
      accentForeground: accentForeground || background || "#FFFFFF",
    },
  };
}

export function shopifyFontFamily(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const slug = value.trim().replace(/_n\d+$/i, "").replace(/-/g, "_");
  if (!slug || slug === "sans_serif" || slug === "serif" || slug === "mono") return null;
  return slug
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function brandImportFromSettingsData(raw: Record<string, unknown>): BrandImportPreview {
  const current = asRecord(raw.current) ?? raw;
  const schemes: BrandColorSet[] = [];
  const colorSchemes = asRecord(current.color_schemes);
  if (colorSchemes) {
    for (const [id, value] of Object.entries(colorSchemes)) {
      const scheme = asRecord(value);
      const settings = asRecord(scheme?.settings) ?? scheme;
      if (!settings) continue;
      const mapped = schemeFromSettings(id, id.replace(/[-_]/g, " "), settings);
      if (mapped) schemes.push(mapped);
    }
  }
  const rootSettings = asRecord(current) ?? {};
  const root = schemeFromSettings("theme", "Storefront", {
    ...rootSettings,
    ...asRecord(rootSettings.colors),
  });
  if (root && schemes.length === 0) schemes.push(root);

  return {
    schemes,
    fonts: {
      display: shopifyFontFamily(current.type_header_font ?? current.type_header_font_family),
      body: shopifyFontFamily(current.type_body_font ?? current.type_body_font_family),
    },
    radius: parseThemeRadius(current),
  };
}

function parseThemeRadius(settings: Record<string, unknown>): number | null {
  const keys = ["buttons_radius", "corner_radius", "card_radius", "buttons_border_radius", "radius"];
  for (const key of keys) {
    const n = Number(settings[key]);
    if (Number.isFinite(n) && n >= 0) return Math.min(48, Math.round(n));
  }
  return null;
}

export function applyBrandToDocument(
  doc: PopupDocument,
  input: { colors?: BrandColorSet["colors"]; fonts?: BrandImportPreview["fonts"]; radius?: number | null },
): PopupDocument {
  const colors = { ...doc.theme.colors, ...(input.colors || {}) };
  const fonts: ThemeTokens["fonts"] = {
    ...doc.theme.fonts,
    ...(input.fonts?.display
      ? {
          display: {
            family: input.fonts.display,
            source: "google" as const,
            weights: doc.theme.fonts.display.weights,
          },
        }
      : {}),
    ...(input.fonts?.body
      ? {
          body: {
            family: input.fonts.body,
            source: "google" as const,
            weights: doc.theme.fonts.body.weights,
          },
        }
      : {}),
  };
  const radius =
    input.radius == null || !Number.isFinite(input.radius)
      ? doc.theme.radius
      : { base: Math.max(0, Math.round(input.radius)) };
  return { ...doc, theme: { ...doc.theme, colors, fonts, radius } };
}
