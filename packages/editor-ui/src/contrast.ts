/** WCAG 2.1 relative luminance and contrast ratio. */

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const value = hex.replace("#", "");
  const n = Number.parseInt(value, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function channel(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(fg: string, bg: string): number {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function passesAaText(fg: string, bg: string): boolean {
  return contrastRatio(fg, bg) >= 4.5;
}

export function passesAaNonText(fg: string, bg: string): boolean {
  return contrastRatio(fg, bg) >= 3;
}

const HEX = /^#([0-9A-Fa-f]{6})$/;

export type ThemeContrastWarning = {
  pair: string;
  ratio: number;
  message: string;
};

/** SPEC 19.7: warn when merchant popup token pairs fail 4.5:1. Does not block save. */
export function themeTextContrastWarnings(colors: Record<string, string>): ThemeContrastWarning[] {
  const pairs: Array<[string, string, string]> = [
    ["text", "background", "Text on background"],
    ["accentForeground", "accent", "Accent label on accent fill"],
  ];
  const warnings: ThemeContrastWarning[] = [];
  for (const [fgKey, bgKey, label] of pairs) {
    const fg = colors[fgKey];
    const bg = colors[bgKey];
    if (!fg || !bg || !HEX.test(fg) || !HEX.test(bg)) continue;
    if (passesAaText(fg, bg)) continue;
    const ratio = Math.round(contrastRatio(fg, bg) * 100) / 100;
    warnings.push({
      pair: `${fgKey}/${bgKey}`,
      ratio,
      message: `${label} is below 4.5:1 (${ratio}:1). You can still save and publish.`,
    });
  }
  return warnings;
}
